import { getPointWithLongerLine } from "@/helpers/angle";
import { hasValidPixelSpacing, PixelSpacingMm } from "@/helpers/pixelSpacing";
import {
  Angle,
  AngleType,
  CalculatedAngle,
  LineLimit,
  Line,
  PointWithIndex,
} from "@/types";

/** Pure geometry behind a measurement tool, kept out of the Konva component
 *  so the numbers that end up in the CSV can be unit-tested. */

export interface Size {
  width: number;
  height: number;
}

type XY = { x: number; y: number };

const isXY = (p: { x: number | null; y: number | null }): p is XY =>
  typeof p.x === "number" && typeof p.y === "number";

const isFullLine = (l: Line | null | undefined): l is { start: XY; end: XY } =>
  !!l && isXY(l.start) && isXY(l.end);

const findPoint = (points: PointWithIndex[], index: number) =>
  points.find((p) => p.index === index);

/** Where the infinite lines through `line1` and `line2` cross, or null if they
 *  are (nearly) parallel or incomplete. */
export function findIntersection(line1: Line, line2: Line): XY | null {
  if (!isFullLine(line1) || !isFullLine(line2)) return null;
  const { start: p1, end: p2 } = line1;
  const { start: p3, end: p4 } = line2;

  const denominator =
    (p1.x - p2.x) * (p3.y - p4.y) - (p1.y - p2.y) * (p3.x - p4.x);
  if (Math.abs(denominator) < 0.001) return null;

  const a = p1.x * p2.y - p1.y * p2.x;
  const b = p3.x * p4.y - p3.y * p4.x;
  return {
    x: (a * (p3.x - p4.x) - (p1.x - p2.x) * b) / denominator,
    y: (a * (p3.y - p4.y) - (p1.y - p2.y) * b) / denominator,
  };
}

/** Angle in degrees between two direction vectors, 0–180. With `acute`, folded
 *  into 0–90 (angle between lines, ignoring direction). Null for a zero vector. */
export function angleBetween(a: XY, b: XY, acute = false): number | null {
  const ma = Math.hypot(a.x, a.y);
  const mb = Math.hypot(b.x, b.y);
  if (ma === 0 || mb === 0) return null;
  const cos = Math.max(-1, Math.min(1, (a.x * b.x + a.y * b.y) / (ma * mb)));
  const deg = (Math.acos(cos) * 180) / Math.PI;
  return acute && deg > 90 ? 180 - deg : deg;
}

/** The plumb line through VerticalLines[0]'s point, spanning the image. */
export function getVerticalLine(
  angle: Angle,
  points: PointWithIndex[],
  size: Size
): Line | null {
  const extra = angle.VerticalLines?.[0];
  if (!extra) return null;
  const pt = findPoint(points, extra.pointIndex);
  if (!pt || !isXY(pt.point)) return null;
  return {
    start: { x: pt.point.x, y: 0 },
    end: { x: pt.point.x, y: size.height },
  };
}

function resolveHorizontalLimit(
  angle: Angle,
  points: PointWithIndex[],
  limit: LineLimit | null | undefined,
  fallback: number
): number {
  if (!limit) return fallback;
  if (limit.type === "point") {
    const pt = findPoint(points, limit.index);
    if (pt && typeof pt.point.x === "number") return pt.point.x;
  }
  if (limit.type === "verticalLine") {
    const v = angle.VerticalLines?.[limit.index];
    const vPt = v && findPoint(points, v.pointIndex);
    if (vPt && typeof vPt.point.x === "number") return vPt.point.x;
  }
  return fallback;
}

/** The horizontal line through HorizontalLines[0]'s point, clipped to its limits. */
export function getHorizontalLine(
  angle: Angle,
  points: PointWithIndex[],
  size: Size
): Line | null {
  const extra = angle.HorizontalLines?.[0];
  if (!extra) return null;
  const pt = findPoint(points, extra.pointIndex);
  if (!pt || !isXY(pt.point)) return null;
  const y = pt.point.y;
  return {
    start: { x: resolveHorizontalLimit(angle, points, extra.startAt, 0), y },
    end: {
      x: resolveHorizontalLimit(angle, points, extra.endAt, size.width),
      y,
    },
  };
}

/** Perpendicular gap from the `LengthFrom` point to the reference line, in px
 *  and (if calibrated) mm. A horizontal gap scales by column spacing, a
 *  vertical one by row spacing. */
export function computeLength(
  angle: Angle,
  points: PointWithIndex[],
  size: Size,
  pixelSpacingMm: PixelSpacingMm
): { px: number; mm: number | null } | undefined {
  if (!angle.LengthFrom) return undefined;
  const pt = findPoint(points, angle.LengthFrom.fromPointIndex);
  if (!pt || !isXY(pt.point)) return undefined;

  const vertical = angle.LengthFrom.referenceLine === "vertical";
  const ref = vertical
    ? getVerticalLine(angle, points, size)
    : getHorizontalLine(angle, points, size);
  const refCoord = vertical ? ref?.start.x : ref?.start.y;
  if (typeof refCoord !== "number") return undefined;

  const px = Math.abs((vertical ? pt.point.x : pt.point.y) - refCoord);
  if (!hasValidPixelSpacing(pixelSpacingMm)) return { px, mm: null };
  const spacing = vertical ? pixelSpacingMm.column : pixelSpacingMm.row;
  return { px, mm: px * spacing };
}

/** The segments of a tool: its Connections (extended by their overlaps) and
 *  then its ParalelLines. Overlaps only lengthen a segment along its own
 *  direction, so they never change an angle. */
export function buildLines(
  angle: Angle,
  points: PointWithIndex[],
  size: Size
): Line[] {
  if (!angle.Connections) return [];
  const lines: Line[] = [];
  const baseOverlap = Math.max(size.width, size.height) / 300;

  angle.Connections.forEach((c) => {
    const first = findPoint(points, c.startIndex);
    const second = findPoint(points, c.endIndex);
    if (!first || !second || !isXY(first.point) || !isXY(second.point)) return;

    const start =
      c.startOverlap !== 0
        ? getPointWithLongerLine(
            first.point,
            second.point,
            c.startOverlap * baseOverlap
          )
        : { ...first.point };
    const end =
      c.endOverlap !== 0
        ? getPointWithLongerLine(
            second.point,
            first.point,
            c.endOverlap * baseOverlap
          )
        : { ...second.point };
    if (isXY(start) && isXY(end)) lines.push({ start, end });
  });

  angle.ParalelLines?.forEach((para) => {
    const conn = angle.Connections[para.atConnection];
    if (!conn) return;
    const origin = findPoint(
      points,
      para.atEnd === "start" ? conn.startIndex : conn.endIndex
    );
    const ref = lines[para.parallelTo];
    if (!origin || !isXY(origin.point) || !isFullLine(ref)) return;
    lines.push({
      start: { ...origin.point },
      end: {
        x: origin.point.x + (ref.end.x - ref.start.x),
        y: origin.point.y + (ref.end.y - ref.start.y),
      },
    });
  });

  return lines;
}

/** Tools that compare two endplates, not two consecutive segments. The order
 *  of an endplate's two points carries no meaning there. */
const ENDPLATE_TOOLS: ReadonlySet<AngleType> = new Set<AngleType>([
  "cebb",
  "proximalThoracicCobb",
  "mainThoracicCobb",
  "thoracolumbarCobb",
  "thoricalSagittalAlignment",
  "thoracolumbar",
]);

/** Points a roughly horizontal endplate vector left to right, so either
 *  placement order gives the same direction. */
const leftToRight = (v: XY): XY =>
  v.x < 0 || (v.x === 0 && v.y < 0) ? { x: -v.x, y: -v.y } : v;

/**
 * The readouts of a tool. With a horizontal (or else vertical) reference line,
 * one acute angle between the first segment and that line, plus the
 * `LengthFrom` gap. Otherwise one angle per ShownedAngle, between the two
 * segments' direction vectors (0° = they continue straight on). For
 * endplate tools both vectors are first oriented left to right, so the
 * result doesn't depend on point order and can still exceed 90°.
 */
export function computeAngles(
  angle: Angle,
  lines: Line[],
  points: PointWithIndex[],
  size: Size,
  pixelSpacingMm: PixelSpacingMm
): CalculatedAngle[] {
  if (!angle.ShownedAngles || !lines.length) return [];
  const length = computeLength(angle, points, size, pixelSpacingMm);

  const ref = angle.HorizontalLines?.length
    ? { line: getHorizontalLine(angle, points, size), dir: { x: 1, y: 0 } }
    : angle.VerticalLines?.length
      ? { line: getVerticalLine(angle, points, size), dir: { x: 0, y: 1 } }
      : null;

  if (ref) {
    const seg = lines[0];
    if (!ref.line || !isFullLine(seg)) return [];
    const at = findIntersection(seg, ref.line);
    if (!at) return [];
    const deg = angleBetween(
      { x: seg.end.x - seg.start.x, y: seg.end.y - seg.start.y },
      ref.dir,
      true
    );
    if (deg === null) return [];
    return [
      {
        ...at,
        angle: deg,
        length: length?.mm ?? undefined,
        lengthPx: length?.px,
      },
    ];
  }

  const result: CalculatedAngle[] = [];
  angle.ShownedAngles.forEach((shown) => {
    const a = lines[shown.connectionA.index];
    const b = lines[shown.connectionB.index];
    if (!isFullLine(a) || !isFullLine(b)) return;
    const at = findIntersection(a, b);
    if (!at) return;
    let va = { x: a.end.x - a.start.x, y: a.end.y - a.start.y };
    let vb = { x: b.end.x - b.start.x, y: b.end.y - b.start.y };
    if (ENDPLATE_TOOLS.has(angle.type)) {
      va = leftToRight(va);
      vb = leftToRight(vb);
    }
    const deg = angleBetween(va, vb);
    if (deg !== null) result.push({ ...at, angle: deg });
  });
  return result;
}
