import { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { APP_MODES, MODULES } from "@/data/modules";
import { useShallow } from "zustand/react/shallow";
import { useAppStore } from "@/store";

const ExternalLink = ({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    className="underline underline-offset-4 hover:text-foreground">
    {children}
  </a>
);

export default function HomePage() {
  const navigate = useNavigate();
  // Image count per workspace, open or stashed.
  const openCounts = useAppStore(
    useShallow((s) => APP_MODES.map((m) => s.sessionOf(m)?.data?.length ?? 0))
  );

  return (
    <div className="flex h-dvh w-dvw flex-col overflow-y-auto bg-background">
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-4 py-10 sm:px-8">
        <h1 className="text-xl font-semibold">Posteval</h1>
        <p className="mt-2 max-w-xl text-sm text-muted-foreground">
          Measures posture in patients with Parkinson&apos;s disease. Place
          anatomical landmarks on a photo or radiograph and get the angles and
          distances, exported as CSV. Images stay in your browser.
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {APP_MODES.map((m, i) => {
            const openCount = openCounts[i];
            return (
              <button
                key={m}
                onClick={() => navigate(`/${m}`)}
                className="flex min-h-40 flex-col justify-between border p-6 text-left hover:border-foreground hover:bg-muted/60 focus-visible:border-foreground focus-visible:outline-hidden">
                <span className="flex flex-col gap-2">
                  <span className="text-2xl font-semibold">
                    {MODULES[m].title}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {MODULES[m].description}
                  </span>
                </span>
                <span className="text-sm text-muted-foreground">
                  {openCount > 0
                    ? `Continue · ${openCount} image${openCount !== 1 ? "s" : ""}`
                    : "Open"}
                </span>
              </button>
            );
          })}
        </div>

        <button
          onClick={() => navigate("/preprocess")}
          className="mt-3 flex flex-col gap-2 border p-6 text-left hover:border-foreground hover:bg-muted/60 focus-visible:border-foreground focus-visible:outline-hidden sm:flex-row sm:items-center sm:justify-between">
          <span className="flex flex-col gap-2">
            <span className="text-lg font-semibold">Preprocess</span>
            <span className="text-sm text-muted-foreground">
              Batch tools for any images: crop, blur faces, detect posture
              landmarks or convert DICOM. Results download as a ZIP.
            </span>
          </span>
          <span className="shrink-0 text-sm text-muted-foreground">Open</span>
        </button>
      </main>

      <footer className="mx-auto w-full max-w-3xl px-4 pb-6 text-center text-xs text-muted-foreground sm:px-8">
        <ExternalLink href="https://neurotools.vfn.cz">NeuroTools</ExternalLink>
        {" · "}
        <ExternalLink href="https://fbmi.cvut.cz">FBME CTU Prague</ExternalLink>
        {" · "}
        <ExternalLink href="https://neurologie.lf1.cuni.cz">
          Dept. of Neurology, 1st Faculty of Medicine, Charles University
        </ExternalLink>
      </footer>
    </div>
  );
}
