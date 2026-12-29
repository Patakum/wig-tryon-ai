import sharp from 'sharp';

/**
 * Sizes supported by the OpenAI image edit endpoint. The selfie is placed on
 * the canvas that best matches its aspect ratio so it is never squashed.
 */
const CANVAS_SIZES = {
  square: { width: 1024, height: 1024 },
  portrait: { width: 1024, height: 1536 },
  landscape: { width: 1536, height: 1024 },
} as const;

export type CanvasLayout = {
  canvasWidth: number;
  canvasHeight: number;
  contentLeft: number;
  contentTop: number;
  contentWidth: number;
  contentHeight: number;
  size: '1024x1024' | '1024x1536' | '1536x1024';
};

export function computeCanvasLayout(
  imageWidth: number,
  imageHeight: number,
): CanvasLayout {
  const ratio = imageWidth / imageHeight;
  const canvas =
    ratio > 1.15
      ? CANVAS_SIZES.landscape
      : ratio < 0.87
        ? CANVAS_SIZES.portrait
        : CANVAS_SIZES.square;

  const scale = Math.min(canvas.width / imageWidth, canvas.height / imageHeight);
  const contentWidth = Math.min(canvas.width, Math.round(imageWidth * scale));
  const contentHeight = Math.min(canvas.height, Math.round(imageHeight * scale));

  return {
    canvasWidth: canvas.width,
    canvasHeight: canvas.height,
    contentWidth,
    contentHeight,
    contentLeft: Math.floor((canvas.width - contentWidth) / 2),
    contentTop: Math.floor((canvas.height - contentHeight) / 2),
    size: `${canvas.width}x${canvas.height}` as CanvasLayout['size'],
  };
}

/**
 * Applies EXIF orientation and returns the oriented image buffer with its
 * dimensions, so layout and mask are computed on what the user actually sees.
 */
export async function orientImage(
  input: Buffer,
): Promise<{ buffer: Buffer; width: number; height: number }> {
  const { data, info } = await sharp(input)
    .rotate()
    .png()
    .toBuffer({ resolveWithObject: true });

  return { buffer: data, width: info.width, height: info.height };
}

/** The selfie scaled to its content rectangle (no padding). */
export function resizeToContent(
  oriented: Buffer,
  layout: CanvasLayout,
): Promise<Buffer> {
  return sharp(oriented)
    .resize(layout.contentWidth, layout.contentHeight, { fit: 'fill' })
    .png()
    .toBuffer();
}

/** The selfie placed on the canvas; padding repeats the edge pixels. */
export function buildCanvasImage(
  content: Buffer,
  layout: CanvasLayout,
): Promise<Buffer> {
  return sharp(content)
    .extend({
      top: layout.contentTop,
      bottom: layout.canvasHeight - layout.contentHeight - layout.contentTop,
      left: layout.contentLeft,
      right: layout.canvasWidth - layout.contentWidth - layout.contentLeft,
      extendWith: 'copy',
    })
    .png()
    .toBuffer();
}

/** fetch that retries transient network failures and 5xx responses. */
export async function fetchWithRetry(url: string): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url);
      if (response.status < 500) return response;
      throw new Error(`Fetch failed (${response.status})`);
    } catch (err) {
      if (attempt >= 3) throw err;
      await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
    }
  }
}

/** The generated image cropped back to the selfie's content area, as a JPEG. */
export async function cropToContent(
  generated: Buffer,
  layout: CanvasLayout,
  outputWidth = layout.contentWidth,
): Promise<Buffer> {
  const content = await sharp(generated)
    .resize(layout.canvasWidth, layout.canvasHeight, { fit: 'fill' })
    .extract({
      left: layout.contentLeft,
      top: layout.contentTop,
      width: layout.contentWidth,
      height: layout.contentHeight,
    })
    .png()
    .toBuffer();

  return sharp(content)
    .resize({ width: outputWidth, withoutEnlargement: true })
    .jpeg({ quality: 92 })
    .toBuffer();
}
