# Posteval

Posteval measures posture in patients with Parkinson's disease. You place anatomical landmarks on standing photographs or radiographs, and Posteval reports the trunk flexion angles, Cobb angles, and spinal balance distances.

## Workspaces

The start page opens one of two workspaces. Each keeps its own images and measurements, so you can switch between them without losing work.

| Workspace | Images | Measurements |
| --- | --- | --- |
| Posture photos (`/photo`) | Front, side, and back photographs | Pisa, Total CC, Upper CC, Back |
| X-ray (`/xray`) | AP and lateral radiographs | CorBl, ApVrt, CorCob, PTCob, MTCob, TLCob, SagBl, ThSAl, LSAl |

After you load images, a guide in the corner of the workspace explains the measurement you pick: which image to use, where each landmark goes, and the result.

## Measure an image

1. Open a workspace from the start page.
2. For X-rays, convert the DICOM files first: click Convert DICOM, drop the `.dcm` files, a folder, or a PACS ZIP, click Convert all, then click Open in workspace. The converted images keep their pixel spacing, so Posteval reports distances in centimetres.
3. While the workspace is empty, drop images or a ZIP anywhere on the page, or click a load button: Load photos, Import ZIP, or Detect posture for photos; Convert DICOM, Import ZIP, or Load PNG/JPG for X-rays. To load a different set later, use Import or Close images first.
4. Click a measurement in the measurement bar. Its landmarks appear on the image.
5. Drag each labelled point onto its landmark. The guide panel in the bottom-right corner says where each point goes and shows the result as you drag.
6. Press the Left Arrow or Right Arrow key to move to the next image.
7. Click Export and choose what to save.

Plain PNG or JPG radiographs give angles only. CorBl, ApVrt, and SagBl need the DICOM scale. On an image without it, their buttons are dimmed, and clicking one explains how to convert the DICOM files.

## Controls

The top bar has these controls:

- The home button and the Posteval name return to the start page.
- The arrows on either side of the file name switch images. In the X-ray workspace, the line under the file name says whether the image has a DICOM scale.
- Detect posture (photos) or Convert DICOM (X-rays) opens Preprocess.
- Import loads a saved session or a converted DICOM ZIP.
- Export saves the measured values as CSV, the current image with lines, all images with lines as a ZIP, or the whole session as a ZIP you can import later.
- Close images removes all loaded images from the workspace.

The measurement bar holds Pan & zoom, one button per measurement grouped by view, and image controls. A check mark on a measurement button means you've dragged at least one of its points on the current image. Only checked measurements go into the CSV and the image ZIP. In Pan & zoom, drag to move the image and scroll to zoom. The image controls on the right flip the image horizontally, set brightness and contrast, and change the line colour.

## Preprocess

Preprocess works on a batch of files. From the start page, Preprocess has four modes. From a workspace, it shows only the modes that fit that workspace: Crop, Face, and Posture for photos, DICOM and Crop for X-rays. Use workspace images loads the images that are already in the workspace.

- Crop removes a percentage from each side of every image. Type the percentages or drag the crop box on the preview.
- Face blurs faces to anonymise photos.
- Posture places the photo landmarks automatically with a MediaPipe pose model.
- DICOM converts radiographs to images with pixel spacing.

Apply crop, Apply blur, and Continue with converted images make the result the new working set, so you can run one mode after another, such as DICOM and then Crop. Open in workspace sends the working set, including results you haven't applied, to the workspace. From the start page, the button is Open in Posture photos or Open in X-ray. Images that came from the workspace keep their measurements, and a crop moves their landmarks with it. Each mode can also download its results as a ZIP that you import later.
