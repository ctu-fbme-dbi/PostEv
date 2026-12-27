import { test, expect } from "@playwright/test";
import JSZip from "jszip";
import { dragLandmark, loadImages, makePng } from "./fixtures";

let png: Buffer;
test.beforeAll(async ({ browser }) => {
  png = await makePng(browser);
});

const imgs = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    name: `img${i + 1}.png`,
    buffer: png,
  }));

test.describe("Home", () => {
  test("shows both workspaces and Preprocess", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Posteval" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Posture photos/ })
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /X-ray/ })).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Preprocess/ })
    ).toBeVisible();
  });

  test("unknown route redirects to start page", async ({ page }) => {
    await page.goto("/nonsense");
    await expect(page).toHaveURL(/\/$/);
  });

  test("trailing slash on a workspace URL still renders the app", async ({
    page,
  }) => {
    await page.goto("/photo/");
    await expect(
      page.getByRole("button", { name: /Load photos/ })
    ).toBeVisible();
    await expect(page).toHaveURL(/\/photo$/);
    await page.goto("/preprocess/?from=xray");
    await expect(page).toHaveURL(/\/preprocess\?from=xray$/);
    await expect(
      page.getByRole("button", { name: /^DICOM/ }).first()
    ).toBeVisible();
  });
});

test.describe("Photo workspace", () => {
  test("empty state offers the three load actions", async ({ page }) => {
    await page.goto("/photo");
    for (const name of [/Load photos/, /Import ZIP/, /Detect posture/]) {
      await expect(page.getByRole("button", { name }).first()).toBeVisible();
    }
    // Export is disabled without images.
    await expect(page.getByRole("button", { name: /Export/ })).toBeDisabled();
  });

  test("load images, navigate with arrows, pick a measurement", async ({
    page,
  }) => {
    await page.goto("/photo");
    await loadImages(page, /Load photos/, imgs(3));

    await expect(page.getByTitle("img1.png")).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByText("2 of 3")).toBeVisible();
    await expect(page.getByTitle("img2.png")).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight"); // past the end: stays
    await expect(page.getByText("3 of 3")).toBeVisible();
    await page.getByTitle("Previous image (←)").click();
    await expect(page.getByText("2 of 3")).toBeVisible();

    await expect(page.getByText("Select a measurement")).toBeVisible();
    const pisa = page.getByRole("button", { name: "Pisa", exact: true });
    await pisa.click();
    await expect(pisa).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("Pisa (trunk lateral flexion)")).toBeVisible();
    await expect(page.getByText("Pubic symphysis")).toBeVisible();
    // Only photo measurements exist in this workspace.
    await expect(page.getByRole("button", { name: /^CorCob/ })).toHaveCount(0);
  });

  test("CSV export is disabled until a landmark is dragged", async ({
    page,
  }) => {
    await page.goto("/photo");
    await loadImages(page, /Load photos/, imgs(1));
    await page.getByRole("button", { name: /Export/ }).click();
    await expect(
      page.getByRole("button", { name: "Measured values (CSV)" })
    ).toBeDisabled();
    await page.keyboard.press("Escape");

    const pisa = page.getByRole("button", { name: "Pisa", exact: true });
    await pisa.click();
    await dragLandmark(page, 0);
    // Check mark on the button, live angle in the guide.
    await expect(pisa.locator("svg")).toBeVisible();
    await expect(page.getByText("Angle", { exact: true })).toBeVisible();
    await expect(page.getByText(/^-?\d+\.\d°$/).first()).toBeVisible();

    await page.getByRole("button", { name: /Export/ }).click();
    const dl = page.waitForEvent("download");
    await page.getByRole("button", { name: "Measured values (CSV)" }).click();
    const download = await dl;
    expect(download.suggestedFilename()).toMatch(/\.csv$/);
    const csv = await (await download.createReadStream()).toArray();
    expect(Buffer.concat(csv).toString()).toMatch(/pisa/i);
  });

  test("session export downloads a ZIP", async ({ page }) => {
    await page.goto("/photo");
    await loadImages(page, /Load photos/, imgs(2));
    await page.getByRole("button", { name: /Export/ }).click();
    const dl = page.waitForEvent("download");
    await page.getByRole("button", { name: "Save session (ZIP)" }).click();
    expect((await dl).suggestedFilename()).toMatch(/\.zip$/);
  });

  test("session ZIP round-trips through Import", async ({ page }, info) => {
    await page.goto("/photo");
    await loadImages(page, /Load photos/, imgs(2));
    await page.getByRole("button", { name: /Export/ }).click();
    const dl = page.waitForEvent("download");
    await page.getByRole("button", { name: "Save session (ZIP)" }).click();
    const zipPath = info.outputPath("session.zip");
    await (await dl).saveAs(zipPath);

    page.once("dialog", (d) => d.accept());
    await page.getByTitle("Close images").click();
    await expect(
      page.getByRole("button", { name: /Load photos/ })
    ).toBeVisible();

    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: /Import ZIP/ }).click();
    await (await chooser).setFiles(zipPath);
    await expect(page.getByText("1 of 2")).toBeVisible();
  });

  test("imports a ZIP of plain images (Preprocess Crop/Face output)", async ({
    page,
  }) => {
    const zip = new JSZip();
    zip.file("cropped/img10.png", png);
    zip.file("cropped/img2.png", png);
    zip.file("__MACOSX/cropped/._img2.png", "junk");
    const buffer = await zip.generateAsync({ type: "nodebuffer" });

    await page.goto("/photo");
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: /Import ZIP/ }).click();
    await (
      await chooser
    ).setFiles({
      name: "preprocessed.zip",
      mimeType: "application/zip",
      buffer,
    });
    await expect(page.getByText("1 of 2")).toBeVisible();
    // Natural order: img2 before img10.
    await expect(page.getByTitle("img2.png")).toBeVisible();
  });

  test("a damaged image shows an error instead of a blank canvas", async ({
    page,
  }) => {
    await page.goto("/photo");
    await loadImages(page, /Load photos/, [
      { name: "broken.png", buffer: Buffer.from("not a png") },
    ]);
    // exact: the toast's aria-live announcer repeats the title inside longer text.
    await expect(
      page.getByText("Could not open image", { exact: true })
    ).toBeVisible();
  });

  test("Close images asks for confirmation; dismiss keeps images", async ({
    page,
  }) => {
    await page.goto("/photo");
    await loadImages(page, /Load photos/, imgs(1));
    page.once("dialog", (d) => d.dismiss());
    await page.getByTitle("Close images").click();
    await expect(page.getByText("1 of 1")).toBeVisible();
  });
});

test.describe("X-ray workspace", () => {
  test("empty state offers the X-ray load actions", async ({ page }) => {
    await page.goto("/xray");
    for (const name of [/Convert DICOM/, /Import ZIP/, /Load PNG\/JPG/]) {
      await expect(page.getByRole("button", { name }).first()).toBeVisible();
    }
  });

  test("PNG has no scale; length tools are dimmed and open the DICOM prompt", async ({
    page,
  }) => {
    await page.goto("/xray");
    await loadImages(page, /Load PNG\/JPG/, imgs(1));
    await expect(page.getByText(/no scale/)).toBeVisible();

    for (const name of ["CorBl", "ApVrt", "SagBl"]) {
      const btn = page.getByRole("button", { name: new RegExp(`^${name}`) });
      await expect(btn).toHaveAttribute("title", /needs a DICOM image/);
    }
    const dialog = page.getByRole("dialog", { name: "DICOM data required" });
    await page.getByRole("button", { name: /^SagBl/ }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toHaveCount(0);

    // Angle-only tools work without a scale.
    await page.getByRole("button", { name: /^CorCob/ }).click();
    await expect(
      page.getByText("CorCob (coronal Cobb, main curve)")
    ).toBeVisible();
  });

  test("DICOM prompt explains the conversion and links to it", async ({
    page,
  }) => {
    await page.goto("/xray");
    await loadImages(page, /Load PNG\/JPG/, imgs(1));
    await page.getByRole("button", { name: /^CorBl/ }).click();
    const dialog = page.getByRole("dialog", { name: "DICOM data required" });
    await expect(dialog).toContainText("Convert all");
    await dialog.getByRole("button", { name: "Convert DICOM" }).click();
    await expect(page).toHaveURL(/\/preprocess\?from=xray/);
  });
});

test.describe("Workspace isolation", () => {
  test("each workspace keeps its own images", async ({ page }) => {
    await page.goto("/photo");
    await loadImages(page, /Load photos/, imgs(2));

    await page.getByTitle("Choose module").click();
    await expect(
      page.getByRole("button", { name: /Posture photos/ })
    ).toContainText("Continue · 2 images");
    await page.getByRole("button", { name: /X-ray/ }).click();
    await expect(
      page.getByRole("button", { name: /Load PNG\/JPG/ })
    ).toBeVisible();
    await loadImages(page, /Load PNG\/JPG/, imgs(1));

    await page.getByTitle("Choose module").click();
    await page.getByRole("button", { name: /Posture photos/ }).click();
    await expect(page.getByText("1 of 2")).toBeVisible();
    await expect(page.getByTitle("img1.png")).toBeVisible();
  });
});

test.describe("Preprocess", () => {
  const tabButton = (name: string) => ({ name: new RegExp(`^${name}`) });

  test("from start page shows all four modes", async ({ page }) => {
    await page.goto("/preprocess");
    for (const name of ["Crop", "Face", "Posture", "DICOM"]) {
      await expect(
        page.getByRole("button", tabButton(name)).first()
      ).toBeVisible();
    }
  });

  test("from X-ray workspace shows only DICOM and Crop", async ({ page }) => {
    await page.goto("/preprocess?from=xray");
    await expect(
      page.getByRole("button", tabButton("DICOM")).first()
    ).toBeVisible();
    await expect(
      page.getByRole("button", tabButton("Crop")).first()
    ).toBeVisible();
    await expect(page.getByRole("button", tabButton("Face"))).toHaveCount(0);
    await expect(page.getByRole("button", tabButton("Posture"))).toHaveCount(0);
  });

  test("from photo workspace shows Crop, Face, Posture", async ({ page }) => {
    await page.goto("/preprocess?from=photo");
    for (const name of ["Crop", "Face", "Posture"]) {
      await expect(
        page.getByRole("button", tabButton(name)).first()
      ).toBeVisible();
    }
    await expect(page.getByRole("button", tabButton("DICOM"))).toHaveCount(0);
  });
});
