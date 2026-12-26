import { create } from "zustand";
import {
  Angles,
  AngleType,
  Data,
  PhotoAngleValues,
  PointWithIndex,
  UsedAngle,
  View,
  CalculatedAngle,
} from "./types";
import toolsData, { Tool, findTool } from "./data/tools";
import { anglesData } from "./angles";
import { hasValidPixelSpacing, needsCalibration } from "./helpers/pixelSpacing";
import { exportPhotosWithJson } from "./helpers/export";
import {
  freshImageData,
  importPhotosWithJson,
  isZipFile,
} from "./helpers/import";
import { loadImageFromBlob } from "./helpers/image";
import { AppMode } from "./data/modules";
import JSZip, { type OnUpdateCallback } from "jszip";
import type Konva from "konva";
import { downloadBlob } from "./helpers/download";

/** What a workspace keeps while the other one is open. */
export interface ModeSession {
  data: Data[] | null;
  photoAngleValues: PhotoAngleValues[];
  importedZipName?: string;
  view: View;
}

interface AppState {
  /** Workspace the loaded images belong to; null until one is opened. */
  mode: AppMode | null;
  tool: string;
  tools: Tool[];
  toolbarHeight: number;
  data: Data[] | null;
  view: View;
  photoAngleValues: PhotoAngleValues[];
  download: boolean;
  zipDownload: boolean;
  zipProgress: number;
  lineColor: string;
  importedZipName?: string;
  /** codeName of the length tool blocked for lack of DICOM calibration; drives
   *  the prompt modal, null when closed. */
  dicomRequiredTool: string | null;
  setDicomRequiredTool: (tool: string | null) => void;
  /** Sessions of the workspaces that aren't open, restored by setMode. */
  stashedSessions: Partial<Record<AppMode, ModeSession>>;
  /** Opens a workspace, parking the current one's images so nothing is lost. */
  setMode: (mode: AppMode) => void;
  /** A workspace's images and results, whether it is open or stashed. */
  sessionOf: (mode: AppMode) => ModeSession | undefined;
  /** Opens a workspace on images handed over from Preprocess, replacing its
   *  current images. */
  openInWorkspace: (mode: AppMode, session: Omit<ModeSession, "view">) => void;
  setToolbarHeight: (height: number) => void;
  setTool: (tool: string) => void;
  changeTool: (tool: string) => void;
  setFiles: (files: File[], cropped?: boolean) => void;
  setPoints: (points: PointWithIndex[]) => void;
  /** Marks the current image's open measurement as placed: the user has
   *  dragged one of its points. Drives the check mark and the exports. */
  markAngleUsed: () => void;
  handlePhotoAngleValues: (
    calculateAngle: CalculatedAngle,
    index?: number
  ) => void;
  exportAnglesToCSV: () => void;
  handleZipDownload: (stage: Konva.Stage) => Promise<void>;
  handleZipImport: (file: File) => Promise<void>;
  setView: (view: View) => void;
  setDownload: (value: boolean) => void;
  handleDisableFilesTools: (index: number) => void;
  setLineColor: (color: string) => void;
  setImageAdjust: (brightness: number, contrast: number) => void;
}

const initialTools = toolsData.map((tool) => {
  if (tool.children) {
    const newChildren = tool.children.map((childTool) => {
      const toolsToDisable = [
        "flip",
        "previous",
        "next",
        "export",
        "downloadImage",
        "removeFiles",
        "downloadImages",
        "exportAngles",
      ];
      if (toolsToDisable.includes(childTool.codeName)) {
        return { ...childTool, disabled: true };
      }
      return childTool;
    });
    return { ...tool, children: newChildren };
  }

  return tool;
}) as Tool[];

const getRootFolderNameFromData = (data: Data[]): string | null => {
  if (!data || data.length === 0) return null;
  const first = data[0];
  const rel = first.file?.webkitRelativePath || "";
  if (!rel) return null;
  const parts = rel.split("/");
  return parts.length > 1 ? parts[parts.length - 2] : null;
};

/** Base name for files exported from a session: the imported ZIP's name,
 *  else the folder the images came from. */
const sessionName = (data: Data[], importedZipName?: string): string | null =>
  importedZipName || getRootFolderNameFromData(data);

/** Quote a CSV field if it contains a delimiter, quote or newline. */
const csvField = (value: string) =>
  /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;

export const useAppStore = create<AppState>((set, get) => {
  const setLastSelectedAngleTool = (
    index: number,
    angleTool: string | null
  ) => {
    const data = get().data;
    if (!data?.[index]) return;
    const newData = [...data];
    newData[index] = { ...data[index], lastSelectedAngleTool: angleTool };
    set({ data: newData });
  };

  return {
    mode: null,
    tool: "drag",
    tools: initialTools,
    toolbarHeight: 0,
    data: null,
    view: { tool: "drag", index: 0 },
    photoAngleValues: [],
    download: false,
    zipDownload: false,
    zipProgress: 0,
    lineColor: "#88fa2a",
    importedZipName: undefined,
    dicomRequiredTool: null,
    stashedSessions: {},

    setDicomRequiredTool: (tool) => set({ dicomRequiredTool: tool }),

    setMode: (mode) => {
      const {
        mode: current,
        data,
        photoAngleValues,
        importedZipName,
        view,
        stashedSessions,
      } = get();
      if (current === mode) return;
      const { [mode]: target, ...rest } = stashedSessions;
      set({
        mode,
        stashedSessions:
          current !== null
            ? {
                ...rest,
                [current]: { data, photoAngleValues, importedZipName, view },
              }
            : rest,
        data: target?.data ?? null,
        photoAngleValues: target?.photoAngleValues ?? [],
        importedZipName: target?.importedZipName,
        view: target?.view ?? { tool: "drag", index: 0 },
        tool: "drag",
      });
      get().handleDisableFilesTools(get().view.index);
    },

    sessionOf: (mode) => {
      const {
        mode: current,
        data,
        photoAngleValues,
        importedZipName,
        view,
        stashedSessions,
      } = get();
      return mode === current
        ? { data, photoAngleValues, importedZipName, view }
        : stashedSessions[mode];
    },

    openInWorkspace: (mode, { data, photoAngleValues, importedZipName }) => {
      get().setMode(mode);
      set({
        data,
        photoAngleValues,
        importedZipName,
        view: { tool: "drag", index: 0 },
        tool: "drag",
      });
      get().handleDisableFilesTools(0);
    },

    setToolbarHeight: (height) => {
      if (get().toolbarHeight !== height) {
        set({ toolbarHeight: height });
      }
    },
    setTool: (tool) => set({ tool }),
    setView: (view) => set({ view }),
    setDownload: (value) => set({ download: value }),
    setLineColor: (color) => set({ lineColor: color }),

    setImageAdjust: (brightness, contrast) => {
      const { data, view } = get();
      if (!data) return;
      const newData = [...data];
      newData[view.index] = { ...newData[view.index], brightness, contrast };
      set({ data: newData });
    },

    changeTool: async (tool) => {
      const { data, view } = get();

      // Length tools need DICOM calibration. Without it, block the tool and show the prompt.
      if (
        needsCalibration(tool) &&
        data?.[view.index] &&
        !hasValidPixelSpacing(data[view.index].pixelSpacingMm)
      ) {
        set({ dicomRequiredTool: tool });
        return;
      }

      if (tool === "downloadImage") {
        set({ download: true });
        return;
      }

      if (tool === "downloadImages") {
        set({ tool: "downloadImages" });
        return;
      }

      if (tool === "next" || tool === "previous") {
        if (!data) return;
        const curIndex = view.index;
        if (curIndex === -1) return;
        const newIndex = tool === "next" ? curIndex + 1 : curIndex - 1;
        if (newIndex < 0 || newIndex >= data.length) return;
        set({ tool: "drag" });
        set({ view: { tool, index: newIndex } });
        get().handleDisableFilesTools(newIndex);
        return;
      }

      if (tool === "export") {
        const { data, photoAngleValues, importedZipName } = get();
        if (!data) return;

        const exportName =
          sessionName(data, importedZipName) ?? "exported_files";

        await exportPhotosWithJson(data, photoAngleValues, exportName);
        return;
      }

      if (tool === "exportAngles") {
        get().exportAnglesToCSV();
        return;
      }

      if (tool === "import") {
        document.getElementById("import-input")?.click();
        return;
      }

      if (tool === "removeFiles") {
        const state = get();
        if (!state.data || state.data.length === 0) return;
        set({
          data: null,
          photoAngleValues: [],
          importedZipName: undefined,
          view: { tool: "drag", index: 0 },
          tool: "drag",
        });
        get().handleDisableFilesTools(0);
        return;
      }

      if (tool === "flip") {
        const { data, view } = get();
        if (!data) return;
        const newData = [...data];
        newData[view.index] = {
          ...data[view.index],
          isFlipped: !data[view.index].isFlipped,
        };
        set({ data: newData });
        return;
      }

      const found = findTool(get().tools, tool);
      if (!found) return;

      if (found.angle && data?.[view.index]) {
        const current = data[view.index];
        const newData = [...data];
        newData[view.index] = { ...current, lastSelectedAngleTool: tool };
        set({ data: newData });
      }
      set({ tool });
    },

    handleDisableFilesTools: (index) => {
      const { tools, data } = get();
      const noData = !data || data.length === 0;
      // The CSV holds only placed measurements, so there must be one.
      const anyPlaced =
        data?.some((d) => Object.values(d.usedAngle).some(Boolean)) ?? false;

      const newTools = tools.map((tool) => {
        if (tool.children) {
          const newChildren = tool.children.map((childTool) => {
            switch (childTool.codeName) {
              case "previous":
                return { ...childTool, disabled: noData || index === 0 };
              case "next":
                return {
                  ...childTool,
                  disabled: noData || index === (data ? data.length - 1 : 0),
                };
              case "flip":
              case "removeFiles":
              case "export":
              case "downloadImage":
              case "downloadImages":
                return { ...childTool, disabled: noData };
              case "import":
                return { ...childTool, disabled: false };
              case "exportAngles":
                return {
                  ...childTool,
                  disabled: !anyPlaced,
                };
              default:
                return childTool;
            }
          });
          return { ...tool, children: newChildren };
        }

        return tool;
      }) as Tool[];
      set({ tools: newTools });
    },

    setFiles: (newFiles, cropped) => {
      const state = get();
      if (state.data !== null) return;

      const newData: Data[] = [];
      const newPhotoAngleValues: PhotoAngleValues[] = [];

      let rootFolder = "";

      if (newFiles.length > 0 && "webkitRelativePath" in newFiles[0]) {
        const firstPath = newFiles[0].webkitRelativePath || "";
        const parts = firstPath.split("/").filter(Boolean);
        if (parts.length > 1) rootFolder = parts[0];
      }

      for (const file of newFiles) {
        newData.push(freshImageData(file, cropped));
        newPhotoAngleValues.push({ name: file.name, angles: [] });
      }

      set({
        photoAngleValues: newPhotoAngleValues,
        data: newData,
        view: { tool: "drag", index: 0 },
        importedZipName: rootFolder || undefined,
      });
      get().handleDisableFilesTools(0);
    },

    markAngleUsed: () => {
      const { data, view } = get();
      const current = data?.[view.index];
      const angleTool = current?.lastSelectedAngleTool as
        keyof UsedAngle | null | undefined;
      if (!data || !current || !angleTool || current.usedAngle[angleTool])
        return;
      const newData = [...data];
      newData[view.index] = {
        ...current,
        usedAngle: { ...current.usedAngle, [angleTool]: true },
      };
      set({ data: newData });
      // The first placed measurement enables the CSV export.
      get().handleDisableFilesTools(view.index);
    },

    setPoints: (points) => {
      const { data, view } = get();
      if (!points || !data || !data[view.index]) return;

      const currentData = data[view.index];
      if (!currentData.angle || !currentData.angle.points) return;

      const currentPoints = currentData.angle.points;
      const newPoints = [...currentPoints];
      for (const { point, index } of points) {
        if (
          index >= 0 &&
          index < newPoints.length &&
          typeof point.x === "number" &&
          typeof point.y === "number"
        ) {
          newPoints[index] = { ...newPoints[index], x: point.x, y: point.y };
        }
      }

      const newAngle = { ...currentData.angle, points: newPoints } as Angles;
      const newData = [...data];
      newData[view.index] = { ...newData[view.index], angle: newAngle };
      set({ data: newData });
    },

    handlePhotoAngleValues: (calculateAngle, index) => {
      const { photoAngleValues, data, view } = get();
      const viewIndex = index ?? view.index;
      if (!data || viewIndex >= data.length) return;

      const angleTool = data[viewIndex].lastSelectedAngleTool;
      if (!angleTool) return;

      const newPhotoAngleValues = [...photoAngleValues];
      if (!newPhotoAngleValues[viewIndex]) return;

      const updatedAngles = newPhotoAngleValues[viewIndex].angles.filter(
        (angle) => angle.type !== angleTool
      );

      const knownAngleTools = [
        "totalCC",
        "pisa",
        "back",
        "upperCC",
        "apicalVertebra",
        "coronalBalance",
        "sagittalBalance",
        "thoricalSagittalAlignment",
        "thoracolumbar",
        "cebb",
        "proximalThoracicCobb",
        "mainThoracicCobb",
        "thoracolumbarCobb",
      ];
      if (knownAngleTools.includes(angleTool)) {
        updatedAngles.push({
          type: angleTool as AngleType,
          value: calculateAngle,
        });
      }

      newPhotoAngleValues[viewIndex] = {
        ...newPhotoAngleValues[viewIndex],
        angles: updatedAngles,
      };
      set({ photoAngleValues: newPhotoAngleValues });
    },

    exportAnglesToCSV: () => {
      const { data, photoAngleValues } = get();
      if (!data || !photoAngleValues || photoAngleValues.length === 0) return;

      const hasPixelSpacing = data.some((d) =>
        hasValidPixelSpacing(d.pixelSpacingMm)
      );

      let csvContent = hasPixelSpacing
        ? "Photo Name,Angle Name,Angle Value (deg),Length (cm)\n"
        : "Photo Name,Angle Name,Angle Value (deg)\n";
      for (let idx = 0; idx < photoAngleValues.length; idx++) {
        const photo = photoAngleValues[idx];
        const fileData = data[idx];
        if (!fileData) continue;

        // Export only placed measurements. One that was opened but not touched
        // still has its random start points.
        photo.angles
          .filter((angle) => fileData.usedAngle[angle.type as keyof UsedAngle])
          .forEach((angle) => {
            const photoName = fileData.file.name;
            const angleName = angle.type;
            // HideAngle tools (ApVrt) have no degree value, so their cell stays blank.
            const angleDef = anglesData[
              angle.type as keyof typeof anglesData
            ] as { HideAngle?: boolean } | undefined;
            const angleValue = angleDef?.HideAngle
              ? ""
              : angle.value.angle.toFixed(2);
            const length =
              hasPixelSpacing && typeof angle.value.length === "number"
                ? (angle.value.length / 10).toFixed(2)
                : "";
            const row = hasPixelSpacing
              ? [photoName, angleName, angleValue, length]
              : [photoName, angleName, angleValue];
            csvContent += row.map(csvField).join(",") + "\n";
          });
      }

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      downloadBlob(blob, "angle_values.csv");
    },

    handleZipImport: async (file) => {
      if (!isZipFile(file)) {
        throw new Error("Invalid file type. Please upload a zip file.");
      }

      const { data: newData, photoAngleValues: importedAngleValues } =
        await importPhotosWithJson(file);

      set({
        data: newData,
        view: { tool: "drag", index: 0 },
        tool: "drag",
        photoAngleValues: importedAngleValues,
        importedZipName: file.name.replace(/\.zip$/i, ""),
      });
      get().handleDisableFilesTools(0);
    },

    handleZipDownload: async (stage) => {
      const { data, tool, view, importedZipName } = get();
      if (!data || !stage) return;
      // Snapshot so the finally block can put every photo back as it was.
      const originalLastTools = data.map((d) => d.lastSelectedAngleTool);

      const originalView = view;
      const originalTool = tool;
      set({ zipDownload: true, zipProgress: 0 });

      const zip = new JSZip();
      let totalFiles = 0;

      data.forEach((photo) =>
        Object.values(photo.usedAngle).forEach((used) => {
          if (used) totalFiles++;
        })
      );

      let currentFile = 0;
      const currentScale = stage.scale();
      const currentPosition = stage.position();
      const currentSize = stage.size();

      try {
        for (let photoIndex = 0; photoIndex < data.length; photoIndex++) {
          const photo = data[photoIndex];
          if (!photo) continue;

          const mimeType = photo.file.type || "image/png";
          const extension = mimeType.split("/")[1] || "png";
          const baseName = photo.file.name.split(".").slice(0, -1).join(".");
          const anglesUsed = Object.keys(photo.usedAngle).filter(
            (key) => photo.usedAngle[key as keyof UsedAngle]
          );

          for (const angleName of anglesUsed) {
            set({
              view: { tool: angleName, index: photoIndex },
              tool: angleName,
            });

            setLastSelectedAngleTool(photoIndex, angleName);

            await new Promise((r) => setTimeout(r, 100));

            const img = await loadImageFromBlob(photo.file);

            await new Promise((r) => setTimeout(r, 400));

            if (
              stage.size().width !== img.width ||
              stage.size().height !== img.height
            )
              stage.size({ width: img.width, height: img.height });

            if (stage.scale().x !== 1 || stage.scale().y !== 1)
              stage.scale({ x: 1, y: 1 });

            if (stage.position().x !== 0 || stage.position().y !== 0)
              stage.position({ x: 0, y: 0 });

            const dataUrl = stage.toDataURL({ pixelRatio: 1, mimeType });
            const resp = await fetch(dataUrl);
            const blob = await resp.blob();
            const filename = `${baseName}_${angleName}.${extension}`;
            zip.file(filename, blob);

            currentFile++;
            set({ zipProgress: (currentFile / totalFiles) * 100 });
          }
        }

        const onUpdate: OnUpdateCallback = (meta) =>
          set({ zipProgress: meta.percent });
        const content = await zip.generateAsync({ type: "blob" }, onUpdate);

        const name = sessionName(data, importedZipName);
        const zipName = name ? `${name}_photos.zip` : "photos.zip";

        downloadBlob(content, zipName);
      } catch (error) {
        console.error("ZIP export failed:", error);
        throw error;
      } finally {
        // Restore every photo's last tool here so a failed export can't leave one switched.
        const current = get().data;
        if (current) {
          set({
            data: current.map((d, i) =>
              i < originalLastTools.length
                ? { ...d, lastSelectedAngleTool: originalLastTools[i] }
                : d
            ),
          });
        }
        set({
          view: originalView,
          tool: originalTool,
          zipDownload: false,
          zipProgress: 0,
        });
        stage.size(currentSize);
        stage.scale(currentScale);
        stage.position(currentPosition);
      }
    },
  };
});
