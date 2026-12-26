import { Browser, Page, expect } from "@playwright/test";

/** Renders a solid-colour PNG through the browser, so tests need no binary fixtures. */
export async function makePng(
  browser: Browser,
  colour = "#888",
  width = 400,
  height = 600
): Promise<Buffer> {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(
    `<body style="margin:0;background:${colour};width:${width}px;height:${height}px"></body>`
  );
  const buf = await page.screenshot({ type: "png" });
  await page.close();
  return buf;
}

/** Loads images into an empty workspace through the "Load …" button's file chooser. */
export async function loadImages(
  page: Page,
  buttonName: RegExp,
  files: { name: string; buffer: Buffer }[]
) {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: buttonName }).click();
  await (
    await chooser
  ).setFiles(files.map((f) => ({ ...f, mimeType: "image/png" })));
  await expect(page.getByText(`1 of ${files.length}`)).toBeVisible();
}

interface KonvaNode {
  draggable: () => boolean;
  getClientRect: () => { x: number; y: number; width: number; height: number };
}
interface KonvaGlobal {
  stages: {
    find: (selector: string) => KonvaNode[];
    container: () => HTMLElement;
  }[];
}

/** Drags the n-th landmark on the Konva stage by (dx, dy) screen pixels. */
export async function dragLandmark(page: Page, n = 0, dx = 40, dy = 40) {
  const handle = await page.waitForFunction((i) => {
    // Konva registers itself on window. Each landmark is a pair of circles (halo + core).
    const stage = (window as unknown as { Konva?: KonvaGlobal }).Konva
      ?.stages[0];
    const circle = stage?.find("Circle").filter((c) => c.draggable())[i * 2];
    if (!stage || !circle) return null;
    // getClientRect is relative to the stage container, not the page.
    const box = stage.container().getBoundingClientRect();
    const r = circle.getClientRect();
    return { x: box.left + r.x + r.width / 2, y: box.top + r.y + r.height / 2 };
  }, n);
  const { x, y } = (await handle.jsonValue())!;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 10 });
  await page.mouse.up();
}
