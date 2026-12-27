export interface Tool {
  name: string;
  codeName: string;
  children?: ChildTool[];
  disabled?: boolean;
  angle?: boolean;
}

export interface ChildTool {
  name: string;
  angle?: boolean;
  codeName: string;
  disabled?: boolean;
}

const tools: Tool[] = [
  {
    name: "Photo manipulation",
    codeName: "photomanipulation",
    children: [
      {
        name: "Drag",
        codeName: "drag",
      },
      {
        name: "Flip Photo",
        codeName: "flip",
      },
    ],
  },
  {
    name: "Front",
    codeName: "front",
    children: [
      {
        angle: true,
        name: "Pisa",
        codeName: "pisa",
      },
    ],
  },
  {
    name: "Side",
    codeName: "side",
    children: [
      {
        angle: true,
        name: "TotalCC",
        codeName: "totalCC",
      },
      {
        angle: true,
        name: "UpperCC",
        codeName: "upperCC",
      },
    ],
  },
  {
    name: "Back",
    codeName: "backparent",
    children: [
      {
        angle: true,
        name: "Back",
        codeName: "back",
      },
    ],
  },
  {
    name: "PhotoSwitch",
    codeName: "photoswitch",
    children: [
      {
        name: "Previous",
        codeName: "previous",
      },
      {
        name: "Next",
        codeName: "next",
      },
    ],
  },
  {
    name: "XRAY",
    codeName: "xray",
    // AP-film measurements first, then lateral-film.
    children: [
      {
        angle: true,
        name: "CorBl",
        codeName: "coronalBalance",
      },
      {
        angle: true,
        name: "ApVrt",
        codeName: "apicalVertebra",
      },
      {
        angle: true,
        name: "CorCob",
        codeName: "cebb",
      },
      {
        angle: true,
        name: "PTCob",
        codeName: "proximalThoracicCobb",
      },
      {
        angle: true,
        name: "MTCob",
        codeName: "mainThoracicCobb",
      },
      {
        angle: true,
        name: "TLCob",
        codeName: "thoracolumbarCobb",
      },
      {
        angle: true,
        name: "SagBl",
        codeName: "sagittalBalance",
      },
      {
        angle: true,
        name: "ThSAl",
        codeName: "thoricalSagittalAlignment",
      },
      {
        angle: true,
        name: "LSAl",
        codeName: "thoracolumbar",
      },
    ],
  },
  {
    name: "ImportExport",
    codeName: "importexport",
    children: [
      {
        name: "Export",
        codeName: "export",
      },
      {
        name: "Import",
        codeName: "import",
      },
    ],
  },
  {
    name: "LoadedFilemanagment",
    codeName: "lfmanagment",
    children: [
      {
        name: "Download Image",
        codeName: "downloadImage",
      },
      {
        name: "Download Images",
        codeName: "downloadImages",
      },
      {
        name: "Export Angles",
        codeName: "exportAngles",
      },
    ],
  },
  {
    name: "Remove Files",
    codeName: "removeFiles",
  },
];

/** Finds a tool by codeName among the groups and their children. */
export const findTool = (
  list: Tool[],
  codeName: string
): Tool | ChildTool | undefined =>
  list
    .flatMap((t) => [t, ...(t.children ?? [])])
    .find((t) => t.codeName === codeName);

/** Short toolbar label for a tool, e.g. "CorBl" for coronalBalance. */
export const toolName = (codeName: string) =>
  findTool(tools, codeName)?.name ?? codeName;

export default tools;
