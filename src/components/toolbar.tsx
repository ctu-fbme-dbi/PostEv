import { cn } from "@/lib/utils";
import { forwardRef, ReactNode, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  IconBookDownload,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconDeviceFloppy,
  IconDownload,
  IconFileSpreadsheet,
  IconFileZip,
  IconFlipVertical,
  IconHome,
  IconImageInPicture,
  IconSettingsAutomation,
  IconX,
  IconHandMove,
  IconCheck,
} from "@tabler/icons-react";
import { Tool, findTool, toolName } from "@/data/tools";
import { AppMode, MODULES, preprocessPath } from "@/data/modules";
import { useShallow } from "zustand/react/shallow";
import { useAppStore } from "@/store";
import { hasValidPixelSpacing, needsCalibration } from "@/helpers/pixelSpacing";
import { Button } from "./ui/button";
import { ColorPicker } from "./ui/color_picker";
import { ImageAdjust } from "./ui/image_adjust";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";

interface ToolbarProps {
  className?: string;
  mode: AppMode;
  setTool: (tool: string) => void;
  tool: string;
  tools: Tool[];
}

const ToolButton = ({
  active,
  shown,
  muted,
  title,
  onClick,
  children,
}: {
  active: boolean;
  shown?: boolean;
  muted?: boolean;
  title: string;
  onClick: () => void;
  children: ReactNode;
}) => (
  <button
    title={title}
    aria-pressed={active}
    onClick={onClick}
    className={cn(
      "flex h-8 items-center gap-1.5 border-r border-foreground/15 px-3 text-sm last:border-r-0",
      active
        ? "bg-foreground font-medium text-background"
        : cn(
            "hover:bg-muted",
            shown && "shadow-[inset_0_-2px_0_hsl(var(--foreground))]",
            muted && "text-muted-foreground"
          )
    )}>
    {children}
  </button>
);

const MenuItem = ({
  icon,
  label,
  disabled,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  disabled?: boolean;
  onClick: () => void;
}) => (
  <button
    disabled={disabled}
    onClick={onClick}
    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent disabled:pointer-events-none disabled:opacity-40">
    {icon}
    {label}
  </button>
);

const Toolbar = forwardRef<HTMLDivElement, ToolbarProps>(
  ({ className, mode, tool, setTool, tools }, ref) => {
    const navigate = useNavigate();
    const [exportOpen, setExportOpen] = useState(false);
    const { lineColor, setLineColor, data, view, setImageAdjust } = useAppStore(
      useShallow((s) => ({
        lineColor: s.lineColor,
        setLineColor: s.setLineColor,
        data: s.data,
        view: s.view,
        setImageAdjust: s.setImageAdjust,
      }))
    );

    const isDisabled = (codeName: string) =>
      findTool(tools, codeName)?.disabled ?? false;

    const current = data?.[view.index];
    const noData = !current;
    const calibrated = hasValidPixelSpacing(current?.pixelSpacingMm);
    const mod = MODULES[mode];

    const runExport = (codeName: string) => {
      setExportOpen(false);
      setTool(codeName);
    };

    const importSession = () => {
      if (
        noData ||
        window.confirm(
          "Importing replaces the loaded images. Unsaved measurements will be lost."
        )
      ) {
        setTool("import");
      }
    };

    const closeImages = () => {
      if (
        window.confirm(
          "Close all loaded images? Unsaved measurements will be lost."
        )
      ) {
        setTool("removeFiles");
      }
    };

    return (
      <div ref={ref} className={cn("border-b bg-card", className)}>
        {/* Row 1: where am I, which image, file actions */}
        <div className="flex h-12 items-center gap-2 px-2 sm:px-3">
          <Button
            variant="ghost"
            size="icon"
            title="Choose module"
            onClick={() => navigate("/")}>
            <IconHome size={18} />
          </Button>
          <div className="flex min-w-0 items-baseline gap-2">
            <button
              type="button"
              title="Back to start page"
              className="hidden font-semibold hover:underline sm:inline"
              onClick={() => navigate("/")}>
              Posteval
            </button>
            <span className="hidden text-muted-foreground sm:inline">/</span>
            <span className="truncate font-medium">{mod.title}</span>
          </div>

          {current && data && (
            <div className="mx-auto flex min-w-0 items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                title="Previous image (←)"
                disabled={isDisabled("previous")}
                onClick={() => setTool("previous")}>
                <IconChevronLeft size={18} />
              </Button>
              <div className="flex min-w-0 flex-col items-center leading-tight">
                <span
                  className="max-w-[16rem] truncate text-sm font-medium"
                  title={current.file.name}>
                  {current.file.name}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {view.index + 1} of {data.length}
                  {mod.showsCalibration &&
                    (calibrated ? " · DICOM scale" : " · no scale")}
                </span>
              </div>
              <Button
                variant="ghost"
                size="icon"
                title="Next image (→)"
                disabled={isDisabled("next")}
                onClick={() => setTool("next")}>
                <IconChevronRight size={18} />
              </Button>
            </div>
          )}

          <div
            className={cn(
              "flex shrink-0 items-center gap-1",
              noData && "ml-auto"
            )}>
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5"
              title={mod.preprocessHint}
              onClick={() => navigate(preprocessPath(mode))}>
              <IconSettingsAutomation size={16} />
              <span className="hidden sm:inline">{mod.preprocessLabel}</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5"
              title="Import a saved session or converted DICOM ZIP"
              onClick={importSession}>
              <IconFileZip size={16} />
              <span className="hidden lg:inline">Import</span>
            </Button>
            <Popover open={exportOpen} onOpenChange={setExportOpen}>
              <PopoverTrigger asChild disabled={noData}>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  disabled={noData}>
                  <IconDownload size={16} />
                  <span className="hidden sm:inline">Export</span>
                  <IconChevronDown size={14} />
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-64 p-1">
                <MenuItem
                  icon={<IconFileSpreadsheet size={16} />}
                  label="Measured values (CSV)"
                  disabled={isDisabled("exportAngles")}
                  onClick={() => runExport("exportAngles")}
                />
                <MenuItem
                  icon={<IconImageInPicture size={16} />}
                  label="Current image with lines"
                  disabled={isDisabled("downloadImage")}
                  onClick={() => runExport("downloadImage")}
                />
                <MenuItem
                  icon={<IconBookDownload size={16} />}
                  label="All images with lines (ZIP)"
                  disabled={isDisabled("downloadImages")}
                  onClick={() => runExport("downloadImages")}
                />
                <div className="my-1 h-px bg-border" />
                <MenuItem
                  icon={<IconDeviceFloppy size={16} />}
                  label="Save session (ZIP)"
                  disabled={isDisabled("export")}
                  onClick={() => runExport("export")}
                />
              </PopoverContent>
            </Popover>
            {!noData && (
              <Button
                variant="ghost"
                size="icon"
                title="Close images"
                onClick={closeImages}>
                <IconX size={18} />
              </Button>
            )}
          </div>
        </div>

        {/* Row 2: measurements of this module + image controls */}
        {!noData && (
          <div className="flex h-12 items-center gap-1 overflow-x-auto border-t px-2 sm:px-3">
            <div className="flex shrink-0 border border-foreground/25">
              <ToolButton
                active={tool === "drag"}
                title="Pan with the mouse, zoom with the wheel"
                onClick={() => setTool("drag")}>
                <IconHandMove size={16} />
                Pan & zoom
              </ToolButton>
            </div>

            {mod.groups.map((group) => (
              <div
                key={group.name}
                className="ml-3 flex shrink-0 items-center gap-2">
                <span className="hidden text-xs text-muted-foreground xl:inline">
                  {group.name}
                </span>
                <div className="flex border border-foreground/25">
                  {group.measurements.map((meas) => {
                    const used =
                      current.usedAngle[
                        meas.codeName as keyof typeof current.usedAngle
                      ];
                    const locked =
                      needsCalibration(meas.codeName) && !calibrated;
                    return (
                      <ToolButton
                        key={meas.codeName}
                        active={tool === meas.codeName}
                        // Shown on the image while panning, so mark it even when not the active tool.
                        shown={current.lastSelectedAngleTool === meas.codeName}
                        muted={locked}
                        title={
                          locked
                            ? `${meas.title}, needs a DICOM image`
                            : meas.title
                        }
                        onClick={() => setTool(meas.codeName)}>
                        {toolName(meas.codeName)}
                        {used && (
                          <IconCheck size={13} className="-mr-1 opacity-60" />
                        )}
                      </ToolButton>
                    );
                  })}
                </div>
              </div>
            ))}

            <div className="ml-auto flex shrink-0 items-center gap-1 pl-2">
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                title="Flip image horizontally"
                disabled={isDisabled("flip")}
                onClick={() => setTool("flip")}>
                <IconFlipVertical size={18} />
              </Button>
              <ImageAdjust
                brightness={current.brightness ?? 100}
                contrast={current.contrast ?? 100}
                onChange={setImageAdjust}
              />
              <ColorPicker
                value={lineColor}
                onChange={setLineColor}
                className="h-8 w-8"
                title="Line colour"
              />
            </div>
          </div>
        )}
      </div>
    );
  }
);

export default Toolbar;
