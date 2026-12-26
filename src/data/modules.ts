/** The app is split into two independent workspaces: posture photos and X-rays. */
export type AppMode = "photo" | "xray";

export const APP_MODES: AppMode[] = ["photo", "xray"];

export const isAppMode = (value: string | null | undefined): value is AppMode =>
  APP_MODES.includes(value as AppMode);

export type PreprocessTab = "crop" | "face" | "posture" | "dicom";

/** Tabs shown when Preprocess is opened without a workspace (from Home). */
export const ALL_PREPROCESS_TABS: PreprocessTab[] = [
  "crop",
  "face",
  "posture",
  "dicom",
];

/** Preprocess for a workspace: it opens on that workspace's images and sends results back. */
export const preprocessPath = (mode: AppMode) => `/preprocess?from=${mode}`;

/** A way to load images into an empty workspace. */
export type LoadAction = "preprocess" | "import" | "images";

/** One landmark the user drags onto the image, keyed by its label on the canvas. */
export interface LandmarkGuide {
  label: string;
  where: string;
}

export interface MeasurementInfo {
  /** codeName from data/tools.ts, also the key in Angles and UsedAngle. */
  codeName: string;
  title: string;
  /** What the result means. */
  summary: string;
  /** Which image to use. */
  image: string;
  landmarks: LandmarkGuide[];
  /** What the app reports once the points are placed. */
  result: string;
}

export interface MeasurementGroup {
  name: string;
  measurements: MeasurementInfo[];
}

export interface ModuleDefinition {
  mode: AppMode;
  title: string;
  /** One line on the home page card: which images go in and what comes out. */
  description: string;
  groups: MeasurementGroup[];
  /** Buttons of the empty workspace; the first one is the primary action. */
  loadActions: { action: LoadAction; label: string }[];
  /** Preprocess tabs for this workspace; the first one opens by default. */
  preprocessTabs: PreprocessTab[];
  /** Name of Preprocess in this workspace: what it does, not "Preprocess". */
  preprocessLabel: string;
  /** One line on why to open Preprocess, shown where images are loaded. */
  preprocessHint: string;
  /** Shown in the guide until a measurement is picked. */
  guideHint: string;
  /** Appended to a failed ZIP import message. */
  importHint?: string;
  /** Whether the toolbar shows if the image has a DICOM scale. */
  showsCalibration: boolean;
}

const photoModule: ModuleDefinition = {
  mode: "photo",
  title: "Posture photos",
  description:
    "Trunk flexion angles (Pisa, camptocormia) from front, side and back photos.",
  loadActions: [
    { action: "images", label: "Load photos…" },
    { action: "import", label: "Import ZIP…" },
    { action: "preprocess", label: "Detect posture…" },
  ],
  preprocessTabs: ["crop", "face", "posture"],
  preprocessLabel: "Detect posture",
  preprocessHint:
    "Detect posture landmarks automatically, crop the photos or blur faces.",
  guideHint:
    "Use the measurement that matches the view of the photo (front, side or back).",
  showsCalibration: false,
  groups: [
    {
      name: "Front view",
      measurements: [
        {
          codeName: "pisa",
          title: "Pisa (trunk lateral flexion)",
          summary: "Lateral bending of the trunk seen from the front.",
          image: "Front photo",
          landmarks: [
            {
              label: "Midpoint feet",
              where: "Midpoint between the feet on the floor",
            },
            { label: "Symphysis", where: "Pubic symphysis" },
            { label: "Jugulum", where: "Jugular (suprasternal) notch" },
          ],
          result:
            "Angle between the extended feet–symphysis line and the symphysis–jugulum line.",
        },
      ],
    },
    {
      name: "Side view",
      measurements: [
        {
          codeName: "totalCC",
          title: "Total CC (total trunk anteflexion)",
          summary: "Forward bending of the whole trunk (camptocormia).",
          image: "Side photo",
          landmarks: [
            { label: "LM", where: "Lateral malleolus" },
            { label: "L5", where: "Spinous process of L5" },
            { label: "C7", where: "Spinous process of C7" },
          ],
          result: "Angle between the extended LM–L5 line and the L5–C7 line.",
        },
        {
          codeName: "upperCC",
          title: "Upper CC (upper trunk anteflexion)",
          summary: "Forward bending of the upper trunk above the fulcrum.",
          image: "Side photo",
          landmarks: [
            { label: "L5", where: "Spinous process of L5" },
            {
              label: "FC",
              where:
                "Fulcrum: apex of the thoracolumbar curve where the trunk bends forward",
            },
            { label: "C7", where: "Spinous process of C7" },
          ],
          result: "Angle between the L5–FC line (extended) and the FC–C7 line.",
        },
      ],
    },
    {
      name: "Back view",
      measurements: [
        {
          codeName: "back",
          title: "Back (posterior trunk lateral flexion)",
          summary: "Lateral bending of the trunk seen from behind.",
          image: "Back photo",
          landmarks: [
            { label: "C7", where: "Spinous process of C7" },
            { label: "L5", where: "Spinous process of L5" },
            { label: "MA", where: "Midpoint between the ankles" },
          ],
          result: "Angle at L5 between the C7–L5 line and the L5–MA line.",
        },
      ],
    },
  ],
};

const xrayModule: ModuleDefinition = {
  mode: "xray",
  title: "X-ray",
  description:
    "Cobb angles, kyphosis, lordosis and spinal balance from AP and lateral radiographs.",
  loadActions: [
    { action: "preprocess", label: "Convert DICOM…" },
    { action: "import", label: "Import ZIP…" },
    { action: "images", label: "Load PNG/JPG…" },
  ],
  preprocessTabs: ["dicom", "crop"],
  preprocessLabel: "Convert DICOM",
  preprocessHint:
    "Convert a DICOM export to images with a mm scale, then crop them if needed.",
  guideHint:
    "AP measurements go on the AP film, sagittal ones on the lateral film.",
  importHint:
    "A ZIP straight from PACS has to be converted in Preprocess → DICOM first.",
  showsCalibration: true,
  groups: [
    {
      name: "AP / coronal",
      measurements: [
        {
          codeName: "coronalBalance",
          title: "CorBl (coronal balance)",
          summary: "Lateral shift of the trunk over the pelvis.",
          image: "AP radiograph",
          landmarks: [
            { label: "C7", where: "Centre of the C7 vertebral body" },
            { label: "S1", where: "Midpoint of the upper endplate of S1" },
          ],
          result:
            "Horizontal distance of S1 from the C7 plumb line (cm) and the tilt angle against the vertical.",
        },
        {
          codeName: "apicalVertebra",
          title: "ApVrt (apical vertebra translation)",
          summary: "How far the apex of the curve deviates from the midline.",
          image: "AP radiograph",
          landmarks: [
            { label: "C7", where: "Centre of the C7 vertebral body" },
            {
              label: "Apex",
              where: "Centre of the most laterally deviated thoracic vertebra",
            },
          ],
          result:
            "Horizontal distance of the apex from the C7 plumb line (cm).",
        },
        {
          codeName: "cebb",
          title: "CorCob (coronal Cobb, main curve)",
          summary: "Magnitude of the main scoliotic curve.",
          image: "AP radiograph",
          landmarks: [
            {
              label: "I – J",
              where: "Along the upper endplate of the upper end vertebra",
            },
            {
              label: "K – L",
              where: "Along the lower endplate of the lower end vertebra",
            },
          ],
          result: "Angle between the two endplate lines.",
        },
        {
          codeName: "proximalThoracicCobb",
          title: "PTCob (proximal thoracic Cobb)",
          summary: "Curve between Th1 and Th3.",
          image: "AP radiograph",
          landmarks: [
            { label: "M – N", where: "Along the upper endplate of Th1" },
            { label: "O – P", where: "Along the lower endplate of Th3" },
          ],
          result: "Angle between the two endplate lines.",
        },
        {
          codeName: "mainThoracicCobb",
          title: "MTCob (main thoracic Cobb)",
          summary: "Curve between Th3 and Th12.",
          image: "AP radiograph",
          landmarks: [
            { label: "Q – R", where: "Along the upper endplate of Th3" },
            { label: "S – T", where: "Along the lower endplate of Th12" },
          ],
          result: "Angle between the two endplate lines.",
        },
        {
          codeName: "thoracolumbarCobb",
          title: "TLCob (thoracolumbar Cobb)",
          summary: "Curve between Th12 and L4.",
          image: "AP radiograph",
          landmarks: [
            { label: "U – V", where: "Along the upper endplate of Th12" },
            { label: "W – X", where: "Along the lower endplate of L4" },
          ],
          result: "Angle between the two endplate lines.",
        },
      ],
    },
    {
      name: "Lateral / sagittal",
      measurements: [
        {
          codeName: "sagittalBalance",
          title: "SagBl (sagittal balance, SVA)",
          summary: "Forward shift of the trunk over the sacrum.",
          image: "Lateral radiograph",
          landmarks: [
            { label: "C7", where: "Centre of the C7 vertebral body" },
            { label: "S1", where: "Posterosuperior corner of S1" },
          ],
          result:
            "Sagittal vertical axis (horizontal distance of S1 from the C7 plumb line, in cm) and the angle against the horizontal.",
        },
        {
          codeName: "thoricalSagittalAlignment",
          title: "ThSAl (thoracic kyphosis)",
          summary: "Sagittal curvature of the thoracic spine.",
          image: "Lateral radiograph",
          landmarks: [
            { label: "A – B", where: "Along the upper endplate of Th2" },
            { label: "C – D", where: "Along the lower endplate of Th12" },
          ],
          result: "Angle between the two endplate lines.",
        },
        {
          codeName: "thoracolumbar",
          title: "LSAl (lumbar lordosis)",
          summary: "Sagittal curvature of the lumbar spine.",
          image: "Lateral radiograph",
          landmarks: [
            { label: "E – F", where: "Along the upper endplate of Th12" },
            { label: "G – H", where: "Along the upper endplate of S1" },
          ],
          result: "Angle between the two endplate lines.",
        },
      ],
    },
  ],
};

export const MODULES: Record<AppMode, ModuleDefinition> = {
  photo: photoModule,
  xray: xrayModule,
};

export const findMeasurement = (codeName: string | null | undefined) => {
  if (!codeName) return undefined;
  for (const mod of Object.values(MODULES)) {
    for (const group of mod.groups) {
      const found = group.measurements.find((m) => m.codeName === codeName);
      if (found) return { module: mod, group, measurement: found };
    }
  }
  return undefined;
};
