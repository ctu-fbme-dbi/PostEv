import JSZip from "jszip";
import { loadImageFromBlob } from "./image";
import { AngleValues, Angles, Data, PhotoAngleValues, Point } from "../types";
import { anglesData, defaultUsedAngle } from "../angles";

// Merges saved values onto the current defaults. ZIPs from older versions
// lack newer tools and points, and the canvas crashes on a missing key.
function mergeAngleWithDefaults(saved: unknown): Angles {
  const savedAngle = (
    saved && typeof saved === "object" ? saved : {}
  ) as Partial<Angles> & {
    points?: unknown;
  };
  const savedPoints = Array.isArray(savedAngle.points) ? savedAngle.points : [];
  return {
    ...anglesData,
    ...savedAngle,
    points: anglesData.points.map(
      (defaultPoint, i) => savedPoints[i] ?? defaultPoint
    ),
  } as Angles;
}

function mergeUsedAngleWithDefaults(saved: unknown) {
  return {
    ...defaultUsedAngle,
    ...(saved && typeof saved === "object" ? saved : {}),
  };
}

/** Measurement state of an image loaded without saved landmarks. */
export const freshImageData = (file: File, cropped?: boolean): Data => ({
  file,
  angle: { ...anglesData, filename: file.name },
  isFlipped: false,
  usedAngle: { ...defaultUsedAngle },
  lastSelectedAngleTool: null,
  cropped,
});

const IMAGE_PATH = /^(.*)\.(png|jpe?g|webp|gif|bmp)$/i;

const imageMimeType = (path: string) => {
  const ext = path.split(".").pop()!.toLowerCase();
  return `image/${ext === "jpg" ? "jpeg" : ext}`;
};

// A ZIP of images without metadata, such as a Crop or Face download from Preprocess.
async function importPlainImages(
  zip: JSZip
): Promise<{ data: Data[]; photoAngleValues: PhotoAngleValues[] }> {
  const paths = Object.values(zip.files)
    .filter(
      (f) =>
        !f.dir && IMAGE_PATH.test(f.name) && !f.name.startsWith("__MACOSX/")
    )
    .map((f) => f.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  if (paths.length === 0) {
    throw new Error(
      "No images or photo metadata found in the zip file. Please upload a file exported from this application."
    );
  }
  const data: Data[] = [];
  for (const path of paths) {
    const blob = await zip.files[path].async("blob");
    const file = new File([blob], path.split("/").pop()!, {
      type: imageMimeType(path),
    });
    Object.defineProperty(file, "webkitRelativePath", { value: path });
    data.push(freshImageData(file));
  }
  return {
    data,
    photoAngleValues: data.map((d) => ({ name: d.file.name, angles: [] })),
  };
}

export const ZIP_MIME_TYPES = [
  "application/zip",
  "application/x-zip-compressed",
];

export const isZipFile = (file: File) =>
  ZIP_MIME_TYPES.includes(file.type) ||
  file.name.toLowerCase().endsWith(".zip");

export const importPhotosWithJson = async (
  file: File
): Promise<{ data: Data[]; photoAngleValues: PhotoAngleValues[] }> => {
  const zip = await JSZip.loadAsync(file);

  const allFiles = Object.keys(zip.files);
  if (allFiles.length === 0) {
    throw new Error(
      "The zip file is empty. Please upload a valid exported file."
    );
  }

  const jsonFiles = allFiles.filter(
    (filename) =>
      filename.endsWith(".json") && !filename.includes("appinfo.json")
  );

  if (jsonFiles.length === 0) return importPlainImages(zip);

  const newData: Data[] = [];
  const newPhotoAngleValues: PhotoAngleValues[] = [];

  let version = "1.0.0";
  if (zip.files["appinfo.json"]) {
    try {
      const infoContent = await zip.file("appinfo.json")!.async("text");
      const info = JSON.parse(infoContent);
      version = info.version || "1.0.0";
    } catch (err) {
      console.warn("Could not parse appinfo.json:", err);
    }
  }

  for (const jsonPath of jsonFiles) {
    try {
      const jsonContent = await zip.file(jsonPath)?.async("text");
      if (!jsonContent) continue;

      const metadata = JSON.parse(jsonContent);
      const baseName = jsonPath.replace(/\.json$/i, "");

      // Match the image next to the JSON regardless of extension case (.JPG etc.).
      const imagePath = allFiles.find(
        (name) => name.match(IMAGE_PATH)?.[1] === baseName
      );
      if (!imagePath) continue;
      const foundExt = imagePath.split(".").pop()!.toLowerCase();

      const blob = await zip.files[imagePath].async("blob");
      const reconstructedFile = new File(
        [blob],
        metadata.filename || `${baseName.split("/").pop()}.${foundExt}`,
        { type: imageMimeType(imagePath) }
      );

      if (metadata.originalPath) {
        Object.defineProperty(reconstructedFile, "webkitRelativePath", {
          value: metadata.originalPath,
          writable: false,
        });
      }

      const versionNum = parseFloat(version);
      let convertedAngles: AngleValues[] = [];

      switch (true) {
        // v1.0.0
        case versionNum < 1.1:
          convertedAngles = metadata.angleValues || [];
          break;

        // v1.1.0
        case versionNum >= 1.1 && versionNum < 1.2: {
          const img = await loadImageFromBlob(blob);
          const width = img.width;
          const height = img.height;

          const scaledPoints = (metadata.angle?.points || []).map((p: Point) =>
            p.x != null && p.y != null
              ? { ...p, x: p.x * width, y: p.y * height }
              : { ...p }
          );

          if (metadata.angle) {
            metadata.angle.points = scaledPoints;
          }

          convertedAngles = (metadata.angleValues || []).map(
            (a: AngleValues) => {
              const v = a.value || {};
              return {
                ...a,
                value:
                  v.x != null && v.y != null
                    ? {
                        ...v,
                        x: v.x * width,
                        y: v.y * height,
                      }
                    : v,
              };
            }
          );
          break;
        }

        case versionNum >= 1.2:
          console.warn(
            `Importer: Unhandled version ${version}. Data may be incomplete.`
          );
          convertedAngles = metadata.angleValues || [];
          break;

        default:
          convertedAngles = metadata.angleValues || [];
          break;
      }

      newData.push({
        file: reconstructedFile,
        angle: mergeAngleWithDefaults(metadata.angle),
        isFlipped: Boolean(metadata.isFlipped),
        usedAngle: mergeUsedAngleWithDefaults(metadata.usedAngle),
        lastSelectedAngleTool: metadata.lastSelectedAngleTool ?? null,
        cropped: metadata.cropped,
        pixelSpacingMm: metadata.pixelSpacingMm || null,
        pixelSpacingSource: metadata.pixelSpacingSource || null,
      });

      newPhotoAngleValues.push({
        name: reconstructedFile.name,
        angles: convertedAngles,
      });
    } catch (error) {
      console.error("Error processing file:", error);
    }
  }

  if (newData.length === 0) {
    throw new Error(
      "No valid photos found in the zip file. The file may have an incorrect format or missing images."
    );
  }

  return { data: newData, photoAngleValues: newPhotoAngleValues };
};
