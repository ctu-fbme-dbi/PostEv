import { Point } from "@/types";

export const getPointWithLongerLine = (
  x: Point,
  y: Point,
  longerBy: number
): Point => {
  if (x.x === null || y.x === null || x.y === null || y.y === null) {
    throw new Error("Points must have x and y values");
  }

  const dx = x.x - y.x;
  const dy = x.y - y.y;

  const length = Math.sqrt(dx ** 2 + dy ** 2);

  const newLength = length + longerBy;

  const unitDx = dx / length;
  const unitDy = dy / length;

  return {
    x: y.x + unitDx * newLength,
    y: y.y + unitDy * newLength,
  };
};
