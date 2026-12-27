import { useCallback, useEffect, useRef, useState } from "react";
import type Konva from "konva";
import { useShallow } from "zustand/react/shallow";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import Toolbar from "@/components/toolbar";
import EmptyState from "@/components/empty_state";
import MeasurementGuide from "@/components/measurement_guide";
import Canvas from "@/canvas";
import { Angles, CalculatedAngle } from "@/types";
import { useAppStore } from "@/store";
import { useToast } from "@/hooks/use-toast";
import { ToastAction } from "@/components/ui/toast";
import { DicomRequiredModal } from "@/components/dicom_required_modal";
import { isAppMode, MODULES, preprocessPath } from "@/data/modules";
import { isEditableTarget } from "@/lib/utils";
import { ZIP_MIME_TYPES } from "@/helpers/import";

export default function WorkspacePage() {
  const params = useParams();
  const mode = isAppMode(params.mode) ? params.mode : null;
  const toolbarRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const { toast } = useToast();
  const navigate = useNavigate();

  const {
    tool,
    tools,
    toolbarHeight,
    data,
    view,
    download,
    zipDownload,
    zipProgress,
    setToolbarHeight,
    changeTool,
    setFiles,
    setPoints,
    handlePhotoAngleValues,
    handleZipDownload,
    handleZipImport,
    setDownload,
    setTool,
    setMode,
    sessionMode,
  } = useAppStore(
    useShallow((s) => ({
      tool: s.tool,
      tools: s.tools,
      toolbarHeight: s.toolbarHeight,
      data: s.data,
      view: s.view,
      download: s.download,
      zipDownload: s.zipDownload,
      zipProgress: s.zipProgress,
      setToolbarHeight: s.setToolbarHeight,
      changeTool: s.changeTool,
      setFiles: s.setFiles,
      setPoints: s.setPoints,
      handlePhotoAngleValues: s.handlePhotoAngleValues,
      handleZipDownload: s.handleZipDownload,
      handleZipImport: s.handleZipImport,
      setDownload: s.setDownload,
      setTool: s.setTool,
      setMode: s.setMode,
      sessionMode: s.mode,
    }))
  );

  useEffect(() => {
    if (mode) setMode(mode);
  }, [mode, setMode]);

  useEffect(() => {
    const el = toolbarRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() =>
      setToolbarHeight(el.offsetHeight)
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [setToolbarHeight]);

  useEffect(() => {
    const handleDownloadImages = async () => {
      if (tool === "downloadImages" && !isDownloading && stageRef.current) {
        try {
          setIsDownloading(true);
          await handleZipDownload(stageRef.current);
          setTool("drag");
        } catch (error) {
          setTool("drag");
          toast({
            variant: "destructive",
            title: "Export failed",
            description:
              error instanceof Error
                ? error.message
                : "Could not create the ZIP file.",
          });
        } finally {
          setIsDownloading(false);
        }
      }
    };

    handleDownloadImages();
  }, [tool, handleZipDownload, setTool, isDownloading, toast]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // Don't hijack arrow keys while typing or adjusting a slider.
      if (isEditableTarget(event.target)) return;
      if (event.key === "ArrowRight") {
        changeTool("next");
      } else if (event.key === "ArrowLeft") {
        changeTool("previous");
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [changeTool]);

  const importZip = useCallback(
    async (file: File) => {
      try {
        await handleZipImport(file);
      } catch (error) {
        toast({
          variant: "destructive",
          title: "Import failed",
          description:
            (error instanceof Error
              ? error.message
              : "An unknown error occurred while importing the file.") +
            (mode && MODULES[mode].importHint
              ? ` ${MODULES[mode].importHint}`
              : ""),
        });
      }
    },
    [handleZipImport, toast, mode]
  );

  // Loose images skip Preprocess, so offer it once they're in.
  const loadImages = useCallback(
    (files: File[]) => {
      setFiles(files);
      if (!mode) return;
      const mod = MODULES[mode];
      toast({
        title: `Loaded ${files.length} image${files.length !== 1 ? "s" : ""}`,
        description: mod.preprocessHint,
        action: (
          <ToastAction
            altText={mod.preprocessLabel}
            onClick={() => navigate(preprocessPath(mode))}>
            {mod.preprocessLabel}
          </ToastAction>
        ),
      });
    },
    [setFiles, mode, toast, navigate]
  );

  const handleFileInput = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (file) await importZip(file);
    event.target.value = "";
  };

  const currentAngle = data?.[view.index]?.angle;

  // Stable identity so the memoised Canvas/Angle don't re-render on every store change.
  const handleCanvasPhotoAngleValues = useCallback(
    (calcAngle: CalculatedAngle) =>
      handlePhotoAngleValues(calcAngle, view.index),
    [handlePhotoAngleValues, view.index]
  );

  if (!mode) return <Navigate to="/" replace />;
  // The store switches sessions in an effect; don't flash the other workspace's images meanwhile.
  const sessionReady = sessionMode === mode;

  return (
    <div className="relative h-dvh w-dvw">
      <Toolbar
        mode={mode}
        setTool={changeTool}
        tool={tool}
        ref={toolbarRef}
        className="fixed top-0 z-20 w-full"
        tools={tools}
      />
      <div
        style={{
          marginTop: toolbarHeight,
          height: `calc(100dvh - ${toolbarHeight}px)`,
        }}>
        <input
          type="file"
          accept={[...ZIP_MIME_TYPES, ".zip"].join(",")}
          id="import-input"
          style={{ display: "none" }}
          onChange={handleFileInput}
        />
        {sessionReady && data === null && (
          <EmptyState
            mode={mode}
            onImages={loadImages}
            onZip={importZip}
            onImportClick={() => changeTool("import")}
          />
        )}
        {sessionReady && data !== null && data[view.index] && (
          <>
            <Canvas
              tool={tool}
              imageFile={data[view.index].file}
              toolbarHeight={toolbarHeight}
              lastAngleTool={data[view.index].lastSelectedAngleTool}
              angles={currentAngle ?? ({} as Angles)}
              curIndex={view.index}
              download={download}
              setDownload={setDownload}
              isFlipped={data[view.index].isFlipped}
              setPoints={setPoints}
              points={currentAngle?.points ?? []}
              stageRef={stageRef}
              handlePhotoAngleValues={handleCanvasPhotoAngleValues}
              brightness={data[view.index].brightness ?? 100}
              contrast={data[view.index].contrast ?? 100}
              pixelSpacingMm={data[view.index].pixelSpacingMm ?? null}
            />
            <MeasurementGuide mode={mode} />
          </>
        )}
      </div>
      <DicomRequiredModal />
      {zipDownload && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="border bg-card p-4 shadow-md">
            <h3 className="mb-2 text-lg font-semibold">Preparing ZIP file…</h3>
            <div className="h-2 w-48 overflow-hidden bg-muted">
              <div
                className="h-full bg-primary transition-[width] duration-300"
                style={{ width: `${zipProgress}%` }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
