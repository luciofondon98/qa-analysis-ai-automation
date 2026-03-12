import { PNG } from "pngjs";
import pixelmatch from "pixelmatch";

export interface PixelDiffResult {
  diffPixels: number;
  totalPixels: number;
  diffPercentage: number;
  diffImageBase64: string;
}

export async function compareScreenshots(
  controlBuffer: Buffer,
  variantBuffer: Buffer
): Promise<PixelDiffResult> {
  const controlPng = PNG.sync.read(controlBuffer);
  const variantPng = PNG.sync.read(variantBuffer);

  // Use the smaller dimensions to avoid out-of-bounds
  const width = Math.min(controlPng.width, variantPng.width);
  const height = Math.min(controlPng.height, variantPng.height);

  // Resize images to common dimensions if needed
  const controlData = resizeImageData(controlPng, width, height);
  const variantData = resizeImageData(variantPng, width, height);

  const diff = new PNG({ width, height });
  const totalPixels = width * height;

  const diffPixels = pixelmatch(controlData, variantData, diff.data, width, height, {
    threshold: 0.1,
  });

  const diffBuffer = PNG.sync.write(diff);
  const diffImageBase64 = diffBuffer.toString("base64");

  return {
    diffPixels,
    totalPixels,
    diffPercentage: (diffPixels / totalPixels) * 100,
    diffImageBase64,
  };
}

function resizeImageData(png: PNG, targetWidth: number, targetHeight: number): Uint8Array {
  if (png.width === targetWidth && png.height === targetHeight) {
    return new Uint8Array(png.data.buffer, png.data.byteOffset, png.data.byteLength);
  }

  const result = new Uint8Array(targetWidth * targetHeight * 4);
  for (let y = 0; y < targetHeight; y++) {
    for (let x = 0; x < targetWidth; x++) {
      const srcIdx = (y * png.width + x) * 4;
      const dstIdx = (y * targetWidth + x) * 4;
      result[dstIdx] = png.data[srcIdx];
      result[dstIdx + 1] = png.data[srcIdx + 1];
      result[dstIdx + 2] = png.data[srcIdx + 2];
      result[dstIdx + 3] = png.data[srcIdx + 3];
    }
  }
  return result;
}
