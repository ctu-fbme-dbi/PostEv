import React, {
  useEffect,
  useState,
  useMemo,
  useCallback,
  useRef,
} from "react";
import {
  buildLines,
  computeAngles,
  getHorizontalLine as getHorizontalLineOf,
  getVerticalLine as getVerticalLineOf,
} from "@/helpers/measure";
import {
  Angle as AngleType,
  CalculatedAngle,
  Line,
  PointWithIndex,
  Point as PointType,
} from "@/types";
import Point from "./point";
import Connection from "./connection";
import { Line as KonvaLine, Text } from "react-konva";
import throttle from "lodash/throttle";
import { useAppStore } from "@/store";

interface AngleProps {
  angle: AngleType;
  points: PointType[];
  photoMax: {
    x: number;
    y: number;
  };
  setPoints: (points: PointWithIndex[]) => void;
  tool: string;
  curIndex: number;
  photoSize: {
    width: number;
    height: number;
  };
  handlePhotoAngleValues: (calculateAngle: CalculatedAngle) => void;
  stageScale: number;
  pixelSpacingMm?: { row: number | null; column: number | null } | null;
}

const Angle = ({
  angle,
  points,
  setPoints,
  curIndex,
  tool,
  photoSize,
  handlePhotoAngleValues,
  stageScale,
  pixelSpacingMm = null,
}: AngleProps) => {
  const lineColor = useAppStore((s) => s.lineColor);
  const markAngleUsed = useAppStore((s) => s.markAngleUsed);
  const [linePoints, setLinePoints] = useState<Line[]>([]);
  const [localPoints, setLocalPoints] = useState<PointWithIndex[]>([]);
  const [calculateAnglesArray, setCalculateAnglesArray] = useState<
    CalculatedAngle[]
  >([]);

  const angleValuesProcessed = useRef<boolean>(false);

  useEffect(() => {
    if (!points || !angle || !angle.Connections) return;

    const neededPoints: PointWithIndex[] = [];

    const pointIndices = new Set<number>();
    angle.Connections.forEach((connection) => {
      pointIndices.add(connection.startIndex);
      pointIndices.add(connection.endIndex);
    });

    Array.from(pointIndices).forEach((index) => {
      if (index >= 0 && index < points.length) {
        const point = points[index];
        let x = point.x;
        let y = point.y;

        if (x === null || y === null) {
          x = photoSize.width / 2 - (Math.random() * photoSize.width) / 4;
          y = photoSize.height / 2 - (Math.random() * photoSize.height) / 4;
        }

        neededPoints.push({
          index,
          point: {
            ...point,
            x,
            y,
            info: point.info || "",
          },
        });
      }
    });

    setLocalPoints(neededPoints);
    angleValuesProcessed.current = false;
  }, [angle, points, photoSize.width, photoSize.height, curIndex, tool]);

  const setPoint = useMemo(
    () =>
      throttle((index: number, point: PointType) => {
        setLocalPoints((prevPoints) => {
          const pointIndex = prevPoints.findIndex((p) => p.index === index);
          if (pointIndex === -1) return prevPoints;

          const currentPoint = prevPoints[pointIndex].point;
          if (
            typeof currentPoint.x === "number" &&
            typeof currentPoint.y === "number" &&
            typeof point.x === "number" &&
            typeof point.y === "number" &&
            currentPoint.x === point.x &&
            currentPoint.y === point.y
          ) {
            return prevPoints;
          }

          const newPoints = [...prevPoints];
          newPoints[pointIndex] = {
            ...newPoints[pointIndex],
            point: { ...point },
          };
          return newPoints;
        });
      }, 16),
    []
  );
  // Drop a pending drag update when switching images so it can't land on the new one.
  useEffect(() => () => setPoint.cancel(), [setPoint, curIndex]);

  const size = useMemo(
    () => ({ width: photoSize.width, height: photoSize.height }),
    [photoSize.width, photoSize.height]
  );

  const getVerticalLine = useCallback(
    () => getVerticalLineOf(angle, localPoints, size),
    [angle, localPoints, size]
  );

  const getHorizontalLine = useCallback(
    () => getHorizontalLineOf(angle, localPoints, size),
    [angle, localPoints, size]
  );

  const calculateAngles = useCallback(() => {
    if (!angle || !angle.ShownedAngles || !linePoints.length) return;

    const newCalculatedAngles = computeAngles(
      angle,
      linePoints,
      localPoints,
      size,
      pixelSpacingMm
    );
    setCalculateAnglesArray(newCalculatedAngles);

    if (newCalculatedAngles.length > 0 && !angleValuesProcessed.current) {
      angleValuesProcessed.current = true;
      handlePhotoAngleValues(newCalculatedAngles[0]);
    }
  }, [
    angle,
    linePoints,
    localPoints,
    size,
    pixelSpacingMm,
    handlePhotoAngleValues,
  ]);

  const updateLinePoints = useCallback(() => {
    if (!angle || !angle.Connections || !localPoints.length) return;
    const newLinePoints = buildLines(angle, localPoints, size);
    setLinePoints((prev) =>
      JSON.stringify(newLinePoints) === JSON.stringify(prev)
        ? prev
        : newLinePoints
    );
  }, [angle, localPoints, size]);

  useEffect(() => {
    if (localPoints.length > 0) {
      updateLinePoints();
    }
  }, [localPoints, updateLinePoints]);

  useEffect(() => {
    if (localPoints.length > 0) {
      setPoints(localPoints);
    }
  }, [localPoints, setPoints]);

  useEffect(() => {
    if (linePoints.length > 0) {
      calculateAngles();
    }
  }, [linePoints, calculateAngles]);

  useEffect(() => {
    angleValuesProcessed.current = false;
  }, [tool]);

  const connections = useMemo(() => {
    return linePoints.map((linePoint, index) => (
      <Connection
        key={`connection-${index}`}
        connection={linePoint}
        stageScale={stageScale}
      />
    ));
  }, [linePoints, stageScale]);

  const angleTexts = useMemo(() => {
    const baseFontSize = 20;
    const fontSize = baseFontSize / Math.max(stageScale, 0.001);
    const offset = fontSize * 0.5;
    const angleLabelOffsetX = fontSize * 0.9;

    // Midpoint of the measured connection line, so the length label sits on
    // the line rather than on the angle vertex.
    const seg = linePoints[0];
    const segMid =
      seg &&
      typeof seg.start.x === "number" &&
      typeof seg.start.y === "number" &&
      typeof seg.end.x === "number" &&
      typeof seg.end.y === "number"
        ? { x: (seg.start.x + seg.end.x) / 2, y: (seg.start.y + seg.end.y) / 2 }
        : null;

    return calculateAnglesArray.flatMap((calculatedAngle, index) => {
      const nodes: React.ReactNode[] = [];

      if (!angle.HideAngle) {
        nodes.push(
          <Text
            key={`angle-${index}`}
            text={`${calculatedAngle.angle.toFixed(1)}°`}
            x={calculatedAngle.x + angleLabelOffsetX}
            y={calculatedAngle.y - offset}
            fill={lineColor}
            fontSize={fontSize}
            shadowBlur={10}
            perfectDrawEnabled={false}
          />
        );
      }

      let lengthLabel: string | null = null;
      if (typeof calculatedAngle.length === "number") {
        lengthLabel = `${(calculatedAngle.length / 10).toFixed(1)} cm`;
      } else if (
        typeof calculatedAngle.lengthPx === "number" &&
        angle.LengthFrom
      ) {
        lengthLabel = `${Math.round(calculatedAngle.lengthPx)} px`;
      }

      if (lengthLabel) {
        const anchor = segMid ?? { x: calculatedAngle.x, y: calculatedAngle.y };
        // Konva Text is top-left anchored; offset back by half the box to centre it.
        const boxW = fontSize * 6;
        const boxH = fontSize * 1.4;
        nodes.push(
          <Text
            key={`length-${index}`}
            text={lengthLabel}
            x={anchor.x}
            y={anchor.y}
            width={boxW}
            height={boxH}
            offsetX={boxW / 2}
            offsetY={boxH / 2}
            align="center"
            verticalAlign="middle"
            fill={lineColor}
            fontSize={fontSize}
            shadowBlur={10}
            perfectDrawEnabled={false}
          />
        );
      }

      return nodes;
    });
  }, [
    calculateAnglesArray,
    linePoints,
    stageScale,
    lineColor,
    angle.HideAngle,
    angle.LengthFrom,
  ]);

  const pointComponents = useMemo(() => {
    return localPoints.map((point) => (
      <Point
        key={`point-${point.index}`}
        point={point.point}
        disabled={false}
        info={point.point.info || ""}
        setFunction={(newPoint) => {
          markAngleUsed();
          setPoint(point.index, newPoint);
        }}
        stageScale={stageScale}
      />
    ));
  }, [localPoints, stageScale, setPoint, markAngleUsed]);

  const verticalLineComponent = useMemo(() => {
    if (!angle.VerticalLines?.length) return null;
    const vLine = getVerticalLine();
    if (
      !vLine ||
      typeof vLine.start.x !== "number" ||
      typeof vLine.start.y !== "number" ||
      typeof vLine.end.x !== "number" ||
      typeof vLine.end.y !== "number"
    )
      return null;
    const sx = vLine.start.x;
    const sy = vLine.start.y;
    const ex = vLine.end.x;
    const ey = vLine.end.y;
    const baseStrokeWidth = 2;
    const strokeWidth = baseStrokeWidth / Math.max(stageScale, 0.001);
    return (
      <KonvaLine
        points={[sx, sy, ex, ey]}
        stroke={lineColor}
        strokeWidth={strokeWidth}
        dash={[10 / stageScale, 6 / stageScale]}
        shadowBlur={1}
        shadowOpacity={0.5}
        perfectDrawEnabled={false}
        listening={false}
      />
    );
  }, [angle.VerticalLines, getVerticalLine, stageScale, lineColor]);

  const horizontalLineComponent = useMemo(() => {
    if (!angle.HorizontalLines?.length) return null;
    const hLine = getHorizontalLine();
    if (
      !hLine ||
      typeof hLine.start.x !== "number" ||
      typeof hLine.start.y !== "number" ||
      typeof hLine.end.x !== "number" ||
      typeof hLine.end.y !== "number"
    )
      return null;
    const sx = hLine.start.x;
    const sy = hLine.start.y;
    const ex = hLine.end.x;
    const ey = hLine.end.y;
    const baseStrokeWidth = 2;
    const strokeWidth = baseStrokeWidth / Math.max(stageScale, 0.001);
    return (
      <KonvaLine
        points={[sx, sy, ex, ey]}
        stroke={lineColor}
        strokeWidth={strokeWidth}
        shadowBlur={1}
        shadowOpacity={0.5}
        perfectDrawEnabled={false}
        listening={false}
      />
    );
  }, [angle.HorizontalLines, getHorizontalLine, stageScale, lineColor]);

  return (
    <>
      {verticalLineComponent}
      {horizontalLineComponent}
      {connections}
      {angleTexts}
      {pointComponents}
    </>
  );
};

export default React.memo(Angle);
