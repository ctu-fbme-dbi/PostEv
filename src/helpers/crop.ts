import { anglesData, defaultUsedAngle } from "@/angles";
import { Angle, AngleType, Data, PhotoAngleValues } from "@/types";
import { loadImageFromBlob } from "./image";

/** A crop in image pixels: top-left corner plus size. */
export interface PixelRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Crop of a workspace image, possibly several crops composed. */
export interface SourceCrop extends PixelRect {
  /** Width of the uncropped image, to mirror the crop for flipped images. */
  sourceWidth: number;
}

/** Crops by a rectangle given as fractions (0–1) of the image size. */
export async function cropFileRelative(
  file: File,
  crop: { x: number; y: number; w: number; h: number }
): Promise<{ file: File; rect: PixelRect; imageWidth: number }> {
  const img = await loadImageFromBlob(file);

  const rect: PixelRect = {
    x: Math.round(crop.x * img.width),
    y: Math.round(crop.y * img.height),
    width: Math.round(crop.w * img.width),
    height: Math.round(crop.h * img.height),
  };

  const canvas = document.createElement("canvas");
  canvas.width = rect.width;
  canvas.height = rect.height;
  canvas.getContext("2d")!.drawImage(img, -rect.x, -rect.y);

  const blob = await new Promise<Blob>((res, rej) =>
    canvas.toBlob(
      (b) => (b ? res(b) : rej(new Error("Could not encode the image."))),
      file.type || "image/png"
    )
  );
  return {
    file: new File([blob], file.name, { type: file.type || "image/png" }),
    rect,
    imageWidth: img.width,
  };
}

/** Applies `inner`, made on an image `imageWidth` wide, on top of `outer`. */
export const composeCrops = (
  outer: SourceCrop | undefined,
  inner: PixelRect,
  imageWidth: number
): SourceCrop =>
  outer
    ? {
        ...inner,
        x: outer.x + inner.x,
        y: outer.y + inner.y,
        sourceWidth: outer.sourceWidth,
      }
    : { ...inner, sourceWidth: imageWidth };

/** Indices into Angles.points that a measurement tool draws from. */
const pointsOfTool = (angle: Angle): number[] => [
  ...(angle.Connections ?? []).flatMap((c) => [c.startIndex, c.endIndex]),
  ...(angle.VerticalLines ?? []).map((l) => l.pointIndex),
  ...(angle.HorizontalLines ?? []).map((l) => l.pointIndex),
  ...(angle.LengthFrom ? [angle.LengthFrom.fromPointIndex] : []),
];

/**
 * Moves an image's landmarks into the coordinates of its cropped version.
 * Landmarks that end up outside the crop are cleared, and so is every result
 * computed from them; the rest keep their values, which a crop doesn't change.
 */
export function cropMeasurements(
  data: Data,
  values: PhotoAngleValues | undefined,
  crop: SourceCrop
): { data: Data; values: PhotoAngleValues | undefined } {
  if (!data.angle) return { data, values };

  // Landmarks of a flipped image are in mirrored coordinates.
  const dx = data.isFlipped ? crop.sourceWidth - crop.x - crop.width : crop.x;
  const dy = crop.y;

  const inside = (x: number, y: number) =>
    x >= 0 && y >= 0 && x <= crop.width && y <= crop.height;

  const lost = new Set<number>();
  const points = data.angle.points.map((p, i) => {
    if (p.x == null || p.y == null) return p;
    const x = p.x - dx;
    const y = p.y - dy;
    if (inside(x, y)) return { ...p, x, y };
    lost.add(i);
    return { ...p, x: null, y: null };
  });

  const brokenTools = new Set(
    (Object.keys(defaultUsedAngle) as AngleType[]).filter((type) =>
      pointsOfTool(anglesData[type]).some((i) => lost.has(i))
    )
  );

  return {
    data: {
      ...data,
      angle: { ...data.angle, points },
      usedAngle: Object.fromEntries(
        Object.entries(data.usedAngle).map(([type, used]) => [
          type,
          used && !brokenTools.has(type as AngleType),
        ])
      ) as Data["usedAngle"],
    },
    values: values && {
      ...values,
      angles: values.angles
        .filter((a) => !brokenTools.has(a.type))
        .map((a) => ({
          ...a,
          value: { ...a.value, x: a.value.x - dx, y: a.value.y - dy },
        })),
    },
  };
}
