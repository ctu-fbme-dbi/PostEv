import { describe, expect, test } from "bun:test";
import {
  calculatePoseAngle,
  confirmSidePose,
  findClosestPoint,
  findFurthestPoint,
  findPoseOrientation,
  midpoint,
} from "@/helpers/poseMath";

/** A w×h mask with a filled rectangle [x0,x1]×[y0,y1]. */
function rectMask(w: number, h: number, x0: number, y0: number, x1: number, y1: number) {
  const m = new Uint8Array(w * h);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) m[y * w + x] = 1;
  return m;
}

describe("calculatePoseAngle", () => {
  test("straight line is 0°", () => {
    expect(calculatePoseAngle([0, 0], [0, 10], [0, 20])).toBeCloseTo(0);
  });
  test("right angle is 90°", () => {
    expect(calculatePoseAngle([0, 0], [0, 10], [10, 10])).toBeCloseTo(90);
  });
  test("folds obtuse angles: 135° interior reads 45°", () => {
    expect(calculatePoseAngle([0, 0], [0, 10], [10, 20])).toBeCloseTo(45);
  });
  test("degenerate input is 0", () => {
    expect(calculatePoseAngle([5, 5], [5, 5], [0, 0])).toBe(0);
  });
});

describe("mask helpers", () => {
  const mask = rectMask(20, 20, 5, 5, 14, 14);
  // Tall, narrow body: its side edges are nearer than the top and bottom.
  const tall = rectMask(20, 20, 7, 0, 12, 19);

  test("findClosestPoint finds the body edge on the requested side", () => {
    expect(findClosestPoint(tall, 20, 20, [10, 10], 1)).toEqual([12, 10]);
    expect(findClosestPoint(tall, 20, 20, [10, 10], -1)).toEqual([7, 10]);
  });

  test("findClosestPoint falls back to the input when nothing is there", () => {
    expect(findClosestPoint(mask, 20, 20, [18, 10], 1)).toEqual([18, 10]);
  });

  test("findFurthestPoint picks the edge pixel furthest from the chord on one side", () => {
    // Chord along x=10, from top to bottom of the rectangle. With y pointing
    // down, direction 1 is the right of the chord, -1 the left.
    const right = findFurthestPoint(mask, 20, 20, [10, 5], [10, 14], 1);
    const left = findFurthestPoint(mask, 20, 20, [10, 5], [10, 14], -1);
    expect(right[0]).toBe(14);
    expect(left[0]).toBe(5);
  });

  test("findFurthestPoint of a zero-length chord is its midpoint", () => {
    expect(findFurthestPoint(mask, 20, 20, [3, 3], [3, 3], 1)).toEqual([3, 3]);
  });
});

describe("pose classification", () => {
  test("side pose: shoulders narrow relative to torso", () => {
    expect(confirmSidePose([0, 0], [0, 100], [0, 0], [30, 0])).toBe(true);
    expect(confirmSidePose([0, 0], [0, 100], [0, 0], [80, 0])).toBe(false);
  });
  test("orientation sign follows the toes", () => {
    expect(findPoseOrientation([50, 0], [70, 0], [80, 0])).toBeLessThan(0);
    expect(findPoseOrientation([50, 0], [20, 0], [30, 0])).toBeGreaterThan(0);
  });
  test("midpoint", () => {
    expect(midpoint([0, 0], [10, 4])).toEqual([5, 2]);
  });
});
