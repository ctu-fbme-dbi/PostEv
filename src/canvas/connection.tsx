import { Line } from "react-konva";
import { Line as LineType } from "@/types";
import { useAppStore } from "@/store";

interface ConnectionProps {
  connection: LineType;
  stageScale: number;
}

const Connection = ({ connection, stageScale }: ConnectionProps) => {
  const { start, end } = connection;
  const lineColor = useAppStore((s) => s.lineColor);

  if (
    typeof start?.x !== "number" ||
    typeof start?.y !== "number" ||
    typeof end?.x !== "number" ||
    typeof end?.y !== "number"
  ) {
    return null;
  }

  const strokeWidth = 2 / Math.max(stageScale, 0.001);

  return (
    <Line
      points={[start.x, start.y, end.x, end.y]}
      stroke={lineColor}
      strokeWidth={strokeWidth}
      shadowBlur={1}
      shadowOpacity={0.5}
      perfectDrawEnabled={false}
      listening={false}
    />
  );
};

export default Connection;
