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

async function fetchMaskBuffer(maskUrl: string): Promise<Buffer> {
  const response = await fetchWithRetry(maskUrl);
  if (!response.ok) {
    throw new Error(`Failed to fetch segmentation mask (${response.status})`);
  }
  return Buffer.from(await response.arrayBuffer());
}

export type Box = { x0: number; y0: number; x1: number; y1: number };

/**
 * Fetches a segmentation mask (white = region) and returns it binarised
 * (0 / 255), one byte per pixel, at the selfie's content size.
 */
export async function loadBinaryMask(
  maskUrl: string,
  layout: CanvasLayout,
): Promise<Buffer> {
  const input = await fetchMaskBuffer(maskUrl);

  return sharp(input)
    .rotate()
    .resize(layout.contentWidth, layout.contentHeight, { fit: 'fill' })
    .grayscale()
    .threshold(128)
    .toColourspace('b-w')
    .raw()
    .toBuffer();
}

/**
 * Bounding box of the main blob of a binary mask. Rows and columns with only
 * a few stray pixels are ignored so noise does not stretch the box.
 */
export function maskBoundingBox(
  mask: Buffer,
  width: number,
  height: number,
): Box | null {
  const rows = new Uint32Array(height);
  const cols = new Uint32Array(width);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x]) {
        rows[y]++;
        cols[x]++;
      }
    }
  }

  const maxRow = Math.max(...rows);
  const maxCol = Math.max(...cols);
  if (maxRow === 0 || maxCol === 0) return null;

  const rowMin = Math.max(2, maxRow * 0.05);
  const colMin = Math.max(2, maxCol * 0.05);
  const ys = [...rows.keys()].filter((y) => rows[y] >= rowMin);
  const xs = [...cols.keys()].filter((x) => cols[x] >= colMin);
  if (ys.length === 0 || xs.length === 0) return null;

  return { x0: xs[0], x1: xs[xs.length - 1], y0: ys[0], y1: ys[ys.length - 1] };
}

/** Grows a binary mask outward by roughly `sigma` pixels. */
function growMask(
  mask: Buffer,
  width: number,
  height: number,
  sigma: number,
  threshold = 40,
): Promise<Buffer> {
  return sharp(mask, { raw: { width, height, channels: 1 } })
    .blur(Math.max(0.5, sigma))
    .threshold(threshold)
    .toColourspace('b-w')
    .raw()
    .toBuffer();
}

/**
 * Builds the area the new hairstyle may occupy, based on the person's face —
 * not on their current hair. A short-haired person can therefore receive a
 * long wig, and an updo or braids do not limit the shape of the new hair.
 *
 * The zone is the head/crown region around the face, two "curtains" beside the
 * face that run down to the chest (where long hair falls), and the old hair,
 * minus the face. The chest between the curtains stays untouched.
 * All inputs/outputs are binary masks at content size.
 */
export async function buildWigZone(params: {
  hairOld: Buffer;
  face: Buffer;
  layout: CanvasLayout;
}): Promise<{ zone: Buffer; reach: Buffer; protect: Buffer; box: Box }> {
  const { hairOld, face, layout } = params;
  const w = layout.contentWidth;
  const h = layout.contentHeight;

  const box = maskBoundingBox(face, w, h);
  if (!box) {
    throw new Error('No face detected in the photo.');
  }

  const fw = box.x1 - box.x0;
  const fh = box.y1 - box.y0;
  const cx = (box.x0 + box.x1) / 2;

  const crownTop = Math.max(0, box.y0 - 1.3 * fh);
  const crownBottom = box.y1 + 0.15 * fh;
  const curtainBottom = Math.min(h, box.y1 + 2.2 * fh);
  // Neck and chest right under the chin are never hair, even on long wigs.
  // Kept narrow so braids or strands hanging next to the neck can still be removed.
  const neckHalfWidth = 0.22 * fw;
  // How far pasted hair may reach. Wider than the edit zone so long, voluminous
  // hair is not clipped into straight, blocky edges.
  const reachBottom = Math.min(h, box.y1 + 3 * fh);

  const geometry = Buffer.alloc(w * h, 0);
  for (let y = 0; y < h; y++) {
    const inCrown = y >= crownTop && y <= crownBottom;
    const inCurtain = y >= box.y0 && y <= curtainBottom;
    if (!inCrown && !inCurtain) continue;

    for (let x = 0; x < w; x++) {
      const dx = Math.abs(x - cx);
      if (
        (inCrown && dx <= 1.4 * fw) ||
        (inCurtain && dx >= neckHalfWidth && dx <= 1.4 * fw)
      ) {
        geometry[y * w + x] = 255;
      }
    }
  }

  const [oldHair, faceGuard] = await Promise.all([
    growMask(hairOld, w, h, w * 0.01),
    // Tight around the face so hair strands right beside it can still change.
    growMask(face, w, h, fw * 0.012),
  ]);

  // Old hair outside this looser box is treated as a segmentation mistake.
  const looseTop = crownTop;
  const looseBottom = curtainBottom;
  const zone = Buffer.alloc(w * h, 0);
  const reach = Buffer.alloc(w * h, 0);
  const protect = Buffer.alloc(w * h, 0);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const dx = Math.abs(x - cx);
      const inNeckStrip = y > crownBottom && dx < neckHalfWidth;
      protect[i] = faceGuard[i] || inNeckStrip ? 255 : 0;

      const looseOldHair =
        oldHair[i] && dx <= 1.8 * fw && y >= looseTop && y <= looseBottom;
      zone[i] = (geometry[i] || looseOldHair) && !protect[i] ? 255 : 0;

      const inReach = y >= crownTop && y <= reachBottom && dx <= 1.9 * fw;
      reach[i] = inReach && !protect[i] ? 255 : 0;
    }
  }

  return { zone, reach, protect, box };
}

/**
 * The pixels that may be taken from the generated image: the old hair plus
 * the new hair, limited to `reach` (which excludes the face and the neck).
 * Everything else keeps the original photo. The mask is smoothed so edges
 * follow hair rather than the blocky outline of a segmentation mask.
 */
export async function buildCompositeMask(params: {
  hairOld: Buffer;
  hairNew: Buffer;
  reach: Buffer;
  protect: Buffer;
  layout: CanvasLayout;
}): Promise<Buffer> {
  const { hairOld, hairNew, reach, protect, layout } = params;
  const w = layout.contentWidth;
  const h = layout.contentHeight;

  const union = Buffer.alloc(w * h, 0);
  for (let i = 0; i < union.length; i++) {
    union[i] = (hairOld[i] || hairNew[i]) && reach[i] ? 255 : 0;
  }

  // Grow to cover hair edges, then round off jagged corners.
  const grown = await growMask(union, w, h, w * 0.008, 60);
  const smooth = await growMask(grown, w, h, w * 0.006, 128);

  const mask = Buffer.alloc(w * h, 0);
  for (let i = 0; i < mask.length; i++) {
    mask[i] = smooth[i] && !protect[i] ? 255 : 0;
  }

  return mask;
}

/**
 * Feathers a content-size binary mask and places it on the canvas
 * (padding = 0, never edited). Returns raw single-channel canvas pixels.
 */
export async function toCanvasMask(
  mask: Buffer,
  layout: CanvasLayout,
  featherRatio = 0.01,
): Promise<Buffer> {
  const { data } = await sharp(mask, {
    raw: { width: layout.contentWidth, height: layout.contentHeight, channels: 1 },
  })
    .blur(Math.max(0.5, layout.contentWidth * featherRatio))
    .extend({
      top: layout.contentTop,
      bottom: layout.canvasHeight - layout.contentHeight - layout.contentTop,
      left: layout.contentLeft,
      right: layout.canvasWidth - layout.contentWidth - layout.contentLeft,
      background: { r: 0, g: 0, b: 0 },
    })
    .toColourspace('b-w')
    .raw()
    .toBuffer({ resolveWithObject: true });

  return data;
}

/** The generated image cropped to the selfie's content area, as a JPEG. */
export function cropGeneratedToContent(
  generated: Buffer,
  layout: CanvasLayout,
): Promise<Buffer> {
  return sharp(generated)
    .resize(layout.canvasWidth, layout.canvasHeight, { fit: 'fill' })
    .extract({
      left: layout.contentLeft,
      top: layout.contentTop,
      width: layout.contentWidth,
      height: layout.contentHeight,
    })
    .jpeg({ quality: 90 })
    .toBuffer();
}

/**
 * Converts the grayscale hair mask to OpenAI's convention:
 * transparent (alpha 0) = edit, opaque (alpha 255) = preserve.
 */
export function toOpenAiMask(
  hairGray: Buffer,
  layout: CanvasLayout,
): Promise<Buffer> {
  const { canvasWidth: width, canvasHeight: height } = layout;
  const rgba = Buffer.alloc(width * height * 4, 0);

  for (let i = 0; i < hairGray.length; i++) {
    rgba[i * 4 + 3] = 255 - hairGray[i];
  }

  return sharp(rgba, { raw: { width, height, channels: 4 } })
    .png()
    .toBuffer();
}

/**
 * Takes the generated hair from the model output and keeps every other pixel
 * from the original photo, so the face, skin and background stay identical.
 * Returns a JPEG at the original content size (no padding).
 */
export async function compositeHairOntoOriginal(params: {
  original: Buffer;
  generated: Buffer;
  hairGray: Buffer;
  layout: CanvasLayout;
  /** Final width; never larger than the original photo, so small photos aren't upscaled. */
  outputWidth?: number;
}): Promise<Buffer> {
  const { original, generated, hairGray, layout, outputWidth } = params;
  const { contentWidth: w, contentHeight: h } = layout;

  const [origRaw, genRaw] = await Promise.all([
    sharp(original).removeAlpha().raw().toBuffer(),
    sharp(generated)
      .resize(layout.canvasWidth, layout.canvasHeight, { fit: 'fill' })
      .extract({
        left: layout.contentLeft,
        top: layout.contentTop,
        width: w,
        height: h,
      })
      .removeAlpha()
      .raw()
      .toBuffer(),
  ]);

  const out = Buffer.alloc(w * h * 3);

  for (let y = 0; y < h; y++) {
    const maskRow = (y + layout.contentTop) * layout.canvasWidth + layout.contentLeft;
    for (let x = 0; x < w; x++) {
      const alpha = hairGray[maskRow + x] / 255;
      const p = (y * w + x) * 3;
      for (let c = 0; c < 3; c++) {
        out[p + c] = Math.round(origRaw[p + c] * (1 - alpha) + genRaw[p + c] * alpha);
      }
    }
  }

  const composed = sharp(out, { raw: { width: w, height: h, channels: 3 } });

  return (outputWidth && outputWidth < w
    ? composed.resize(outputWidth)
    : composed
  )
    .jpeg({ quality: 92 })
    .toBuffer();
}
