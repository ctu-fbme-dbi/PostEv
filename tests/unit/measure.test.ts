import { describe, expect, test } from "bun:test";
import { anglesData } from "@/angles";
import {
  angleBetween,
  buildLines,
  computeAngles,
  findIntersection,
} from "@/helpers/measure";
import { AngleType, PointWithIndex } from "@/types";

const size = { width: 1000, height: 2000 };
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Places landmarks by index, as the canvas hands them to the math. */
const pts = (byIndex: Record<number, [number, number]>): PointWithIndex[] =>
  Object.entries(byIndex).map(([i, [x, y]]) => ({
    index: Number(i),
    point: { x, y },
  }));

/** Runs a tool end to end: landmarks → segments → readouts. */
function measure(
  tool: AngleType,
  byIndex: Record<number, [number, number]>,
  pixelSpacingMm: { row: number; column: number } | null = null
) {
  const angle = anglesData[tool];
  const points = pts(byIndex);
  const lines = buildLines(angle, points, size);
  return computeAngles(angle, lines, points, size, pixelSpacingMm);
}

describe("primitives", () => {
  test("angleBetween", () => {
    expect(angleBetween({ x: 1, y: 0 }, { x: 0, y: 1 })).toBeCloseTo(90);
    expect(angleBetween({ x: 1, y: 0 }, { x: -1, y: 0 })).toBeCloseTo(180);
    expect(angleBetween({ x: 1, y: 0 }, { x: -1, y: 0 }, true)).toBeCloseTo(0);
    expect(angleBetween({ x: 1, y: 1 }, { x: 1, y: 0 })).toBeCloseTo(45);
    expect(angleBetween({ x: 0, y: 0 }, { x: 1, y: 0 })).toBeNull();
  });

  test("findIntersection crosses infinite lines, null when parallel", () => {
    const h = { start: { x: 0, y: 5 }, end: { x: 1, y: 5 } };
    const v = { start: { x: 3, y: 0 }, end: { x: 3, y: 1 } };
    expect(findIntersection(h, v)).toEqual({ x: 3, y: 5 });
    const h2 = { start: { x: 0, y: 9 }, end: { x: 1, y: 9 } };
    expect(findIntersection(h, h2)).toBeNull();
  });
});

describe("photo tools: angle between consecutive segments", () => {
  // LM(0) → L5(1) → C7(2), y grows downwards.
  // Collinear segments have no intersection (findIntersection → null), so a
  // perfectly straight trunk gets no readout at all instead of 0°, and the
  // CSV keeps whatever was there. Only exact alignment triggers it, which
  // integer or auto-detected coordinates can produce.
  test.failing("totalCC is 0° for a straight trunk", () => {
    const [r] = measure("totalCC", {
      0: [500, 1500],
      1: [500, 1000],
      2: [500, 500],
    });
    expect(r.angle).toBeCloseTo(0, 6);
  });

  test("totalCC is the forward lean of C7 over L5", () => {
    const lean = 30;
    const [r] = measure("totalCC", {
      0: [500, 1500],
      1: [500, 1000],
      2: [500 + 500 * Math.tan(rad(lean)), 500],
    });
    expect(r.angle).toBeCloseTo(lean, 6);
    // Reported at L5, where the segments meet.
    expect(r.x).toBeCloseTo(500, 6);
    expect(r.y).toBeCloseTo(1000, 6);
  });

  test("pisa reports the lateral lean of jugulum over symphysis", () => {
    const [r] = measure("pisa", {
      4: [500, 1900],
      5: [500, 1100],
      6: [500 - 600 * Math.tan(rad(12)), 500],
    });
    expect(r.angle).toBeCloseTo(12, 6);
  });

  test("line overlaps don't change the angle", () => {
    // totalCC extends its first segment past L5; the result must not depend
    // on the image size that scales that overlap.
    const angle = anglesData.totalCC;
    const points = pts({ 0: [500, 1500], 1: [500, 1000], 2: [700, 500] });
    const small = computeAngles(
      angle,
      buildLines(angle, points, { width: 10, height: 10 }),
      points,
      { width: 10, height: 10 },
      null
    );
    const big = computeAngles(
      angle,
      buildLines(angle, points, { width: 9000, height: 9000 }),
      points,
      { width: 9000, height: 9000 },
      null
    );
    expect(small[0].angle).toBeCloseTo(big[0].angle, 9);
  });

  test("upperCC adds a parallel helper line through FC", () => {
    const angle = anglesData.upperCC;
    const points = pts({ 1: [500, 1000], 3: [600, 700], 2: [500, 400] });
    const lines = buildLines(angle, points, size);
    // Three connections + one parallel line.
    expect(lines).toHaveLength(4);
    const para = lines[3];
    expect(para.start).toEqual({ x: 600, y: 700, info: undefined } as never);
    // Parallel to L5 → C7 (connection 2): same direction vector.
    expect(para.end.x! - para.start.x!).toBeCloseTo(0);
    expect(para.end.y! - para.start.y!).toBeCloseTo(-600);
  });

  test("incomplete landmarks give no readout", () => {
    expect(measure("totalCC", { 0: [500, 1500], 1: [500, 1000] })).toEqual([]);
  });
});

describe("Cobb tools: angle between two endplates", () => {
  // Upper endplate A(24)→B(25), lower endplate C(26)→D(27).
  const endplate = (cx: number, cy: number, tiltDeg: number, half = 100) => {
    const dx = half * Math.cos(rad(tiltDeg));
    const dy = half * Math.sin(rad(tiltDeg));
    return [
      [cx - dx, cy - dy],
      [cx + dx, cy + dy],
    ] as [number, number][];
  };

  test("cebb: endplates tilted +15° and −20° give 35°", () => {
    const [a, b] = endplate(500, 600, 15);
    const [c, d] = endplate(500, 1200, -20);
    const [r] = measure("cebb", { 24: a, 25: b, 26: c, 27: d });
    expect(r.angle).toBeCloseTo(35, 6);
  });

  test("all coronal Cobb tools share the same math", () => {
    const [a, b] = endplate(500, 600, 10);
    const [c, d] = endplate(500, 1200, -8);
    const tools: [AngleType, number][] = [
      ["proximalThoracicCobb", 28],
      ["mainThoracicCobb", 32],
      ["thoracolumbarCobb", 36],
      ["thoricalSagittalAlignment", 16],
      ["thoracolumbar", 20],
    ];
    for (const [tool, i] of tools) {
      const [r] = measure(tool, { [i]: a, [i + 1]: b, [i + 2]: c, [i + 3]: d });
      expect(r.angle).toBeCloseTo(18, 6);
    }
  });

  test("Cobb does not depend on the order of endplate points", () => {
    const [a, b] = endplate(500, 600, 15);
    const [c, d] = endplate(500, 1200, -20);
    for (const order of [
      { 24: a, 25: b, 26: c, 27: d },
      { 24: a, 25: b, 26: d, 27: c },
      { 24: b, 25: a, 26: c, 27: d },
      { 24: b, 25: a, 26: d, 27: c },
    ]) {
      expect(measure("cebb", order)[0].angle).toBeCloseTo(35, 6);
    }
  });

  test("severe kyphosis over 90° is not folded back", () => {
    // Endplates tilted +50° and −50°: 100°, not 80°.
    const [a, b] = endplate(500, 600, 50);
    const [c, d] = endplate(500, 1200, -50);
    const [r] = measure("thoricalSagittalAlignment", { 16: b, 17: a, 18: c, 19: d });
    expect(r.angle).toBeCloseTo(100, 6);
  });

  test("consecutive-segment tools keep values over 90°", () => {
    // Camptocormia: C7 bent 110° forward of the LM → L5 line.
    const [r] = measure("totalCC", {
      0: [500, 1500],
      1: [500, 1000],
      2: [500 + 500 * Math.sin(rad(110)), 1000 - 500 * Math.cos(rad(110))],
    });
    expect(r.angle).toBeCloseTo(110, 6);
  });
});

describe("X-ray tools with a plumb line and a distance", () => {
  const spacing = { row: 0.2, column: 0.15 };

  test("coronalBalance: S1 offset from the C7 plumb line, in mm by column spacing", () => {
    // C7(11) at x=500, S1(13) 120 px to the right, 1000 px lower.
    const [r] = measure(
      "coronalBalance",
      { 11: [500, 400], 13: [620, 1400] },
      spacing
    );
    expect(r.lengthPx).toBeCloseTo(120);
    expect(r.length).toBeCloseTo(120 * 0.15); // mm; CSV shows /10 → cm
    expect(r.angle).toBeCloseTo((Math.atan(120 / 1000) * 180) / Math.PI, 6);
  });

  test("without pixel spacing the distance stays in px only", () => {
    const [r] = measure("coronalBalance", { 11: [500, 400], 13: [380, 1400] });
    expect(r.lengthPx).toBeCloseTo(120);
    expect(r.length).toBeUndefined();
  });

  test("apicalVertebra: apex offset from the C7 plumb line", () => {
    const [r] = measure(
      "apicalVertebra",
      { 11: [500, 400], 12: [440, 900] },
      spacing
    );
    expect(r.lengthPx).toBeCloseTo(60);
    expect(r.length).toBeCloseTo(60 * 0.15);
  });

  test("sagittalBalance: SVA in mm, angle of C7→S1 against horizontal", () => {
    // C7(14) 300 px anterior of S1(15).
    const [r] = measure(
      "sagittalBalance",
      { 14: [800, 300], 15: [500, 1500] },
      spacing
    );
    expect(r.lengthPx).toBeCloseTo(300);
    expect(r.length).toBeCloseTo(300 * 0.15);
    expect(r.angle).toBeCloseTo((Math.atan(1200 / 300) * 180) / Math.PI, 6);
  });

  test("distances are unsigned: left and right offsets read the same", () => {
    const right = measure("coronalBalance", { 11: [500, 400], 13: [620, 1400] });
    const left = measure("coronalBalance", { 11: [500, 400], 13: [380, 1400] });
    expect(left[0].lengthPx).toBe(right[0].lengthPx!);
  });
});
