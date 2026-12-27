import React, { useState, useEffect, useCallback, useMemo } from "react";
import { Stage, Layer, Image as KonvaImage } from "react-konva";
import {
  Angles,
  Angle as AngleType,
  CalculatedAngle,
  Point,
  PointWithIndex,
} from "@/types";
import Angle from "@/canvas/angle";
import { hasValidPixelSpacing } from "@/helpers/pixelSpacing";
import { adjustPixels, readPixels } from "@/helpers/imageAdjust";
import { loadImageFromBlob } from "@/helpers/image";
// Plain toast(), not useToast(): the hook would re-render the canvas on every toast.
import { toast } from "@/hooks/use-toast";
import throttle from "lodash/throttle";
import type Konva from "konva";
import type { KonvaEventObject } from "konva/lib/Node";

interface CanvasProps {
  imageFile: File;
  toolbarHeight: number;
  tool: string;
  angles: Angles;
  setPoints: (points: PointWithIndex[]) => void;
  download: boolean | null;
  setDownload: (download: boolean) => void;
  isFlipped: boolean;
  points: Point[];
  lastAngleTool: string | null;
  curIndex: number;
  stageRef: React.RefObject<Konva.Stage | null>;
  handlePhotoAngleValues: (calculateAngle: CalculatedAngle) => void;
  brightness?: number;
  contrast?: number;
  pixelSpacingMm?: { row: number | null; column: number | null } | null;
}

const Canvas: React.FC<CanvasProps> = ({
  imageFile,
  toolbarHeight,
  tool,
  angles,
  setPoints,
  download,
  setDownload,
  isFlipped,
  points,
  lastAngleTool,
  curIndex,
  handlePhotoAngleValues,
  stageRef,
  brightness = 100,
  contrast = 100,
  pixelSpacingMm = null,
}) => {
  const [image, setImage] = useState<HTMLImageElement | undefined>();
  const [scale, setScale] = useState<number>(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [photoSize, setPhotoSize] = useState<{ width: number; height: number }>(
    { width: 0, height: 0 }
  );

  // Read the source pixels once per image, and only while an adjustment is
  // active: a full read of a large X-ray is slow. Slider changes only remap them.
  const isAdjusted = brightness !== 100 || contrast !== 100;
  const sourcePixels = useMemo(
    () => (image && isAdjusted ? readPixels(image) : null),
    [image, isAdjusted]
  );

  const filteredImage = useMemo(() => {
    if (!image) return undefined;
    if (!isAdjusted || !sourcePixels) return image;
    return adjustPixels(sourcePixels, brightness, contrast) ?? image;
  }, [image, sourcePixels, isAdjusted, brightness, contrast]);

  const throttledSetPoints = useMemo(
    () => throttle((points: PointWithIndex[]) => setPoints(points), 50),
    [setPoints]
  );
  // The store writes to the current image, so a trailing call after switching would hit the wrong one.
  useEffect(
    () => () => throttledSetPoints.cancel(),
    [throttledSetPoints, curIndex]
  );

  useEffect(() => {
    let cancelled = false;
    loadImageFromBlob(imageFile).then(
      (img) => {
        if (cancelled) return;
        setImage(img);
        setPhotoSize({ width: img.width, height: img.height });
      },
      () => {
        if (cancelled) return;
        setImage(undefined);
        toast({
          variant: "destructive",
          title: "Could not open image",
          description: `${imageFile.name} is damaged or in an unsupported format.`,
        });
      }
    );
    return () => {
      cancelled = true;
    };
  }, [imageFile]);

  useEffect(() => {
    if (!image || !stageRef.current) return;

    const stage = stageRef.current;
    const containerWidth = window.innerWidth;
    const containerHeight = window.innerHeight - toolbarHeight;
    const adjustedWidth = containerWidth * 0.95;
    const adjustedHeight = containerHeight * 0.95;
    const imageAspect = image.width / image.height;

    let newWidth, newHeight;

    if (adjustedWidth / adjustedHeight > imageAspect) {
      newHeight = adjustedHeight;
      newWidth = newHeight * imageAspect;
    } else {
      newWidth = adjustedWidth;
      newHeight = newWidth / imageAspect;
    }

    const newScale = newWidth / image.width;

    const posX = (containerWidth - newWidth) / 2;
    const posY = (containerHeight - newHeight) / 2;

    setScale(newScale);
    setPosition({ x: posX, y: posY });

    stage.width(containerWidth);
    stage.height(containerHeight);
  }, [image, toolbarHeight, stageRef]);

  const handleWheel = useMemo(
    () =>
      throttle((e: KonvaEventObject<WheelEvent>) => {
        if (tool !== "drag") return;

        e.evt.preventDefault();
        const stage = e.target.getStage();
        const pointer = stage?.getPointerPosition();
        if (!stage || !pointer) return;
        const oldScale = stage.scaleX();

        const mousePointTo = {
          x: (pointer.x - stage.x()) / oldScale,
          y: (pointer.y - stage.y()) / oldScale,
        };

        const scaleBy = 1.05;
        const newScale =
          // Wheel up (negative deltaY) zooms in, as in maps and image viewers.
          e.evt.deltaY < 0 ? oldScale * scaleBy : oldScale / scaleBy;

        setScale(newScale);
        setPosition({
          x: -(mousePointTo.x - pointer.x / newScale) * newScale,
          y: -(mousePointTo.y - pointer.y / newScale) * newScale,
        });
      }, 16),
    [tool]
  );
  useEffect(() => () => handleWheel.cancel(), [handleWheel]);

  const downloadImage = useCallback(() => {
    if (!stageRef.current || !image) return;

    const mimeType = imageFile.type || "image/png";
    const extension = mimeType.split("/")[1] || "png";
    const baseName = imageFile.name.split(".").slice(0, -1).join(".");

    const currentScale = scale;
    const currentPosition = position;
    const currentWidth = stageRef.current.width();
    const currentHeight = stageRef.current.height();

    stageRef.current.size({
      width: image.width,
      height: image.height,
    });
    stageRef.current.scale({ x: 1, y: 1 });
    stageRef.current.position({ x: 0, y: 0 });

    setTimeout(() => {
      if (!stageRef.current) return;
      const uri = stageRef.current.toDataURL({
        pixelRatio: 1,
        mimeType,
      });

      stageRef.current.scale({ x: currentScale, y: currentScale });
      stageRef.current.position(currentPosition);
      stageRef.current.size({
        width: currentWidth,
        height: currentHeight,
      });

      const link = document.createElement("a");
      link.download = `${baseName}.${extension}`;
      link.href = uri;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }, 50);
  }, [image, position, scale, imageFile, stageRef]);

  useEffect(() => {
    if (download) {
      downloadImage();
      setDownload(false);
    }
  }, [download, setDownload, downloadImage]);

  const handleMouseEnter = useCallback(
    (e: KonvaEventObject<MouseEvent>) => {
      if (tool !== "drag") return;

      const container = e.target.getStage()?.container();
      if (container) {
        container.style.cursor = "grab";
      }
    },
    [tool]
  );

  const handleMouseLeave = useCallback((e: KonvaEventObject<MouseEvent>) => {
    const container = e.target.getStage()?.container();
    if (container) {
      container.style.cursor = "default";
    }
  }, []);

  const AngleComponent = useMemo(() => {
    if (!angles || !lastAngleTool) return null;
    // The tool's config can be missing after an old import or a stale HMR update. Render nothing then.
    const currentAngle = angles[lastAngleTool as keyof Angles] as
      AngleType | undefined;
    if (!currentAngle) return null;

    return (
      <Angle
        angle={currentAngle}
        points={points}
        curIndex={curIndex}
        photoMax={{ x: 100, y: 100 }}
        setPoints={throttledSetPoints}
        tool={tool}
        photoSize={photoSize}
        handlePhotoAngleValues={handlePhotoAngleValues}
        stageScale={scale}
        pixelSpacingMm={pixelSpacingMm}
      />
    );
  }, [
    angles,
    lastAngleTool,
    points,
    curIndex,
    throttledSetPoints,
    tool,
    scale,
    photoSize,
    handlePhotoAngleValues,
    pixelSpacingMm,
  ]);

  const showSpacingBadge = hasValidPixelSpacing(pixelSpacingMm);

  return (
    <>
      <Stage
        ref={stageRef}
        draggable={tool === "drag"}
        width={window.innerWidth}
        height={window.innerHeight - toolbarHeight}
        scaleX={scale}
        scaleY={scale}
        x={position.x}
        y={position.y}
        onWheel={handleWheel}
        onDragEnd={(e) => {
          // Keep state in sync with panning so later re-renders/downloads use the real position.
          if (e.target === e.target.getStage()) {
            setPosition({ x: e.target.x(), y: e.target.y() });
          }
        }}
        perfectDrawEnabled={false}>
        <Layer>
          <KonvaImage
            image={filteredImage}
            scaleX={isFlipped ? -1 : 1}
            x={isFlipped ? image?.width || 0 : 0}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            listening={tool === "drag"}
            perfectDrawEnabled={false}
          />
          {AngleComponent}
        </Layer>
      </Stage>
      {/* Sibling of the Stage, because react-konva can't render HTML inside it. */}
      {showSpacingBadge && pixelSpacingMm && (
        <div
          style={{
            position: "fixed",
            left: 12,
            bottom: 12,
            padding: "6px 8px",
            borderRadius: 8,
            background: "rgba(0,0,0,0.7)",
            color: "white",
            fontSize: 12,
            lineHeight: 1.35,
            pointerEvents: "none",
            zIndex: 10,
          }}>
          1px ≈ {pixelSpacingMm.row!.toFixed(3)} ×{" "}
          {pixelSpacingMm.column!.toFixed(3)} mm
        </div>
      )}
    </>
  );
};

export default React.memo(Canvas);
