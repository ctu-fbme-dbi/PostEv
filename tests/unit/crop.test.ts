import { describe, expect, test } from "bun:test";
import { anglesData, defaultUsedAngle } from "@/angles";
import { composeCrops, cropMeasurements } from "@/helpers/crop";
import { Data, PhotoAngleValues } from "@/types";

const withPoints = (
  set: Record<number, [number, number]>,
  extra: Partial<Data> = {}
): Data => {
  const points = anglesData.points.map((p, i) =>
    set[i] ? { ...p, x: set[i][0], y: set[i][1] } : { ...p }
  );
  return {
    file: new File([], "a.png"),
    angle: { ...anglesData, points },
    isFlipped: false,
    usedAngle: { ...defaultUsedAngle, totalCC: true, pisa: true },
    lastSelectedAngleTool: null,
    ...extra,
  };
};

const values = (): PhotoAngleValues => ({
  name: "a.png",
  angles: [
    { type: "totalCC", value: { x: 300, y: 400, angle: 12 } },
    { type: "pisa", value: { x: 50, y: 60, angle: 4 } },
  ],
} as PhotoAngleValues);

const crop = { x: 100, y: 200, width: 500, height: 600, sourceWidth: 1000 };

describe("cropMeasurements", () => {
  test("shifts landmarks into the cropped image and keeps the angle", () => {
    const data = withPoints({ 0: [300, 700], 1: [300, 500], 2: [350, 300] });
    const out = cropMeasurements(data, values(), crop);
    const p = out.data.angle!.points;
    expect([p[0].x, p[0].y]).toEqual([200, 500]);
    expect([p[2].x, p[2].y]).toEqual([250, 100]);
    expect(out.data.usedAngle.totalCC).toBe(true);
    const cc = out.values!.angles.find((a) => a.type === "totalCC")!;
    expect(cc.value.angle).toBe(12);
    expect([cc.value.x, cc.value.y]).toEqual([200, 200]);
  });

  test("a landmark outside the crop clears it and every tool using it", () => {
    // Pisa uses 4, 5, 6; put 6 above the crop.
    const data = withPoints({
      0: [300, 700],
      1: [300, 500],
      2: [350, 300],
      4: [300, 790],
      5: [300, 600],
      6: [300, 150],
    });
    const out = cropMeasurements(data, values(), crop);
    expect(out.data.angle!.points[6].x).toBeNull();
    expect(out.data.usedAngle.pisa).toBe(false);
    expect(out.data.usedAngle.totalCC).toBe(true);
    expect(out.values!.angles.map((a) => a.type)).toEqual(["totalCC"]);
  });

  test("a point exactly on the crop edge is kept", () => {
    const data = withPoints({ 0: [600, 800] });
    const p = cropMeasurements(data, undefined, crop).data.angle!.points[0];
    expect([p.x, p.y]).toEqual([500, 600]);
  });

  test("flipped images crop from the mirrored side", () => {
    // Crop 100..600 of a 1000 px wide image is 400..900 in mirrored coords.
    const data = withPoints({ 0: [450, 700] }, { isFlipped: true });
    const p = cropMeasurements(data, undefined, crop).data.angle!.points[0];
    expect([p.x, p.y]).toEqual([50, 500]);
  });

  test("an image without landmarks is returned unchanged", () => {
    const data = { ...withPoints({}), angle: null };
    expect(cropMeasurements(data, undefined, crop).data).toBe(data);
  });
});

describe("composeCrops", () => {
  test("a first crop records the source width", () => {
    expect(composeCrops(undefined, { x: 1, y: 2, width: 3, height: 4 }, 800))
      .toEqual({ x: 1, y: 2, width: 3, height: 4, sourceWidth: 800 });
  });

  test("a second crop is offset by the first and keeps the original width", () => {
    const first = composeCrops(undefined, { x: 100, y: 50, width: 600, height: 700 }, 1000);
    const second = composeCrops(first, { x: 10, y: 20, width: 300, height: 400 }, 600);
    expect(second).toEqual({ x: 110, y: 70, width: 300, height: 400, sourceWidth: 1000 });
  });
});
