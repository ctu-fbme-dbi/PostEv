import { useNavigate } from "react-router-dom";
import { preprocessPath } from "@/data/modules";
import { IconBodyScan } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { useShallow } from "zustand/react/shallow";
import { useAppStore } from "@/store";
import { toolName } from "@/data/tools";

/** Prompts for a DICOM export when a length tool is picked on an uncalibrated image. */
export function DicomRequiredModal() {
  const navigate = useNavigate();
  const { dicomRequiredTool, setDicomRequiredTool } = useAppStore(
    useShallow((s) => ({
      dicomRequiredTool: s.dicomRequiredTool,
      setDicomRequiredTool: s.setDicomRequiredTool,
    }))
  );

  if (!dicomRequiredTool) return null;

  const label = toolName(dicomRequiredTool);
  const close = () => setDicomRequiredTool(null);

  return (
    <div
      className="fixed inset-0 z-60 flex items-center justify-center bg-black/50"
      onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="dicom-required-title"
        className="mx-4 w-full max-w-md border bg-card p-6 text-card-foreground shadow-md"
        onClick={(e) => e.stopPropagation()}>
        <h3 id="dicom-required-title" className="mb-2 text-lg font-semibold">
          DICOM data required
        </h3>
        <p className="mb-1 text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{label}</span> measures
          a distance in centimetres and needs the scale from a DICOM image.
        </p>
        <p className="mb-4 text-sm text-muted-foreground">
          Convert the DICOM files first: in Convert DICOM, drop the .dcm files,
          a folder or a PACS ZIP, click Convert all, then click Open in
          workspace.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              close();
              navigate(preprocessPath("xray"));
            }}>
            <span className="flex items-center gap-2">
              <IconBodyScan size={16} />
              Convert DICOM
            </span>
          </Button>
        </div>
      </div>
    </div>
  );
}
