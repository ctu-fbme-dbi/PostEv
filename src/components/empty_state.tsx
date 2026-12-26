import { useCallback } from "react";
import { useDropzone } from "react-dropzone";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { isZipFile, ZIP_MIME_TYPES } from "@/helpers/import";
import { AppMode, LoadAction, MODULES, preprocessPath } from "@/data/modules";
import { useToast } from "@/hooks/use-toast";

interface EmptyStateProps {
  mode: AppMode;
  onImages: (files: File[]) => void;
  onZip: (file: File) => void;
  onImportClick: () => void;
}

/** Load actions shown until images are loaded; the whole area is also a drop target. */
export default function EmptyState({
  mode,
  onImages,
  onZip,
  onImportClick,
}: EmptyStateProps) {
  const navigate = useNavigate();
  const { toast } = useToast();

  const onDrop = useCallback(
    (accepted: File[]) => {
      const zip = accepted.find(isZipFile);
      const images = accepted.filter((f) => f.type.startsWith("image/"));
      if (zip) {
        // A ZIP is a whole session, so it can't be mixed with loose images.
        if (accepted.length > 1) {
          toast({
            title: `Imported ${zip.name} only`,
            description: "Drop a ZIP on its own, or images without a ZIP.",
          });
        }
        onZip(zip);
        return;
      }
      if (images.length) onImages(images);
    },
    [onImages, onZip, toast]
  );

  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDrop,
    noClick: true,
    noKeyboard: true,
    accept: {
      "image/jpeg": [],
      "image/png": [],
      "image/gif": [],
      "image/bmp": [],
      "image/webp": [],
      ...Object.fromEntries(ZIP_MIME_TYPES.map((type) => [type, [".zip"]])),
    },
  });

  const handlers: Record<LoadAction, () => void> = {
    preprocess: () => navigate(preprocessPath(mode)),
    import: onImportClick,
    images: open,
  };

  return (
    <div
      {...getRootProps()}
      className="relative flex h-full items-center justify-center bg-background p-4">
      <input {...getInputProps()} />

      <div className="flex flex-col items-center gap-4 text-center">
        <h1 className="text-lg font-semibold">{MODULES[mode].title}</h1>
        <div className="flex flex-wrap justify-center gap-2">
          {MODULES[mode].loadActions.map(({ action, label }, i) => (
            <Button
              key={action}
              variant={i === 0 ? "default" : "outline"}
              onClick={handlers[action]}>
              {label}
            </Button>
          ))}
        </div>
        <p className="max-w-sm text-sm text-muted-foreground">
          {MODULES[mode].preprocessHint}
        </p>
        <p className="text-xs text-muted-foreground">or drop files here</p>
      </div>

      {isDragActive && (
        <div className="pointer-events-none fixed inset-2 z-30 flex items-center justify-center border-2 border-dashed border-foreground bg-background/90">
          <p className="text-sm font-medium">
            Drop images or a ZIP to load them
          </p>
        </div>
      )}
    </div>
  );
}
