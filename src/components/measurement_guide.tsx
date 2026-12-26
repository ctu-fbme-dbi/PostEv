import { useState } from "react";
import { IconChevronDown, IconChevronUp } from "@tabler/icons-react";
import { cn } from "@/lib/utils";
import { anglesData } from "@/angles";
import { AppMode, findMeasurement, MODULES } from "@/data/modules";
import { useShallow } from "zustand/react/shallow";
import { useAppStore } from "@/store";

/** Floating card that explains the active measurement and shows its live result. */
export default function MeasurementGuide({ mode }: { mode: AppMode }) {
  const [collapsed, setCollapsed] = useState(false);
  const { data, view, photoAngleValues } = useAppStore(
    useShallow((s) => ({
      data: s.data,
      view: s.view,
      photoAngleValues: s.photoAngleValues,
    }))
  );

  const current = data?.[view.index];
  if (!current) return null;

  const match = findMeasurement(current.lastSelectedAngleTool);
  const meas = match?.measurement;

  const value = meas
    ? photoAngleValues[view.index]?.angles.find((a) => a.type === meas.codeName)
        ?.value
    : undefined;
  const hideAngle = meas
    ? (
        anglesData[meas.codeName as keyof typeof anglesData] as {
          HideAngle?: boolean;
        }
      )?.HideAngle
    : false;
  const lengthText =
    value?.length != null
      ? `${(value.length / 10).toFixed(2)} cm`
      : value?.lengthPx != null
        ? `${value.lengthPx.toFixed(0)} px`
        : null;

  return (
    <div className="pointer-events-auto fixed right-3 bottom-3 z-10 w-80 max-w-[calc(100vw-1.5rem)] border bg-card text-sm shadow-md">
      <button
        className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-muted/60"
        onClick={() => setCollapsed((c) => !c)}>
        <span className="flex-1 truncate font-medium">
          {meas ? meas.title : "Select a measurement"}
        </span>
        {value && !collapsed && (
          <span className="shrink-0 font-semibold tabular-nums">
            {hideAngle ? lengthText : `${value.angle.toFixed(1)}°`}
          </span>
        )}
        {collapsed ? (
          <IconChevronUp size={16} />
        ) : (
          <IconChevronDown size={16} />
        )}
      </button>

      <div
        className={cn(
          "space-y-3 border-t px-3 pt-2 pb-3",
          collapsed && "hidden"
        )}>
        {!meas ? (
          <p className="text-muted-foreground">
            Pick a measurement in the toolbar. Its landmarks appear on the image
            and this panel explains where each one belongs.{" "}
            {MODULES[mode].guideHint}
          </p>
        ) : (
          <>
            <p className="text-muted-foreground">
              {meas.summary}{" "}
              <span className="text-foreground">Use: {meas.image}.</span>
            </p>
            <ol className="space-y-1.5">
              {meas.landmarks.map((lm) => (
                <li key={lm.label} className="flex gap-2">
                  <span className="w-12 shrink-0 font-mono text-xs leading-5 font-medium">
                    {lm.label}
                  </span>
                  <span className="text-xs leading-5">{lm.where}</span>
                </li>
              ))}
            </ol>
            <p className="text-xs text-muted-foreground">{meas.result}</p>
            {value && (
              <div className="flex gap-6 border-t pt-2">
                {!hideAngle && (
                  <div>
                    <div className="text-xs text-muted-foreground">Angle</div>
                    <div className="text-base font-semibold tabular-nums">
                      {value.angle.toFixed(1)}°
                    </div>
                  </div>
                )}
                {lengthText && (
                  <div>
                    <div className="text-xs text-muted-foreground">
                      Distance
                    </div>
                    <div className="text-base font-semibold tabular-nums">
                      {lengthText}
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
