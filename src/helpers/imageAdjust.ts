// Brightness/contrast applied per pixel. Safari ignores `ctx.filter` on
// off-document canvases, so CSS filter strings can't be relied on.

/** 256-entry lookup table matching CSS `brightness(b%) contrast(c%)`. */
const buildLut = (brightness: number, contrast: number) => {
  const b = brightness / 100;
  const c = contrast / 100;
  const lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) {
    const bright = Math.min(255, v * b);
    lut[v] = (bright - 127.5) * c + 127.5;
  }
  return lut;
};

export const readPixels = (image: HTMLImageElement): ImageData | null => {
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0);
  return ctx.getImageData(0, 0, image.width, image.height);
};

export const adjustPixels = (
  source: ImageData,
  brightness: number,
  contrast: number
): HTMLCanvasElement | null => {
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const lut = buildLut(brightness, contrast);
  const src = source.data;
  const out = ctx.createImageData(source.width, source.height);
  const dst = out.data;
  for (let i = 0; i < src.length; i += 4) {
    dst[i] = lut[src[i]];
    dst[i + 1] = lut[src[i + 1]];
    dst[i + 2] = lut[src[i + 2]];
    dst[i + 3] = src[i + 3];
  }
  ctx.putImageData(out, 0, 0);
  return canvas;
};
