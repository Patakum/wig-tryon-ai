import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import {
  buildCanvasImage,
  computeCanvasLayout,
  cropToContent,
} from '@/src/lib/image-utils';

describe('computeCanvasLayout', () => {
  it('uses a portrait canvas for tall photos and keeps the aspect ratio', () => {
    const layout = computeCanvasLayout(901, 1600);

    expect(layout.size).toBe('1024x1536');
    expect(layout.contentWidth / layout.contentHeight).toBeCloseTo(901 / 1600, 1);
    expect(layout.contentLeft).toBeGreaterThan(0);
  });

  it('uses landscape and square canvases', () => {
    expect(computeCanvasLayout(678, 452).size).toBe('1536x1024');
    expect(computeCanvasLayout(1000, 1000).size).toBe('1024x1024');
  });
});

describe('canvas padding and cropping', () => {
  it('pads the canvas to the exact canvas size', async () => {
    const layout = computeCanvasLayout(500, 1000);
    const content = await sharp({
      create: {
        width: layout.contentWidth,
        height: layout.contentHeight,
        channels: 3,
        background: { r: 10, g: 20, b: 30 },
      },
    })
      .png()
      .toBuffer();

    const meta = await sharp(await buildCanvasImage(content, layout)).metadata();

    expect([meta.width, meta.height]).toEqual([layout.canvasWidth, layout.canvasHeight]);
  });

  it('crops the padding off and never enlarges the result', async () => {
    const layout = computeCanvasLayout(500, 1000);
    const generated = await sharp({
      create: {
        width: layout.canvasWidth,
        height: layout.canvasHeight,
        channels: 3,
        background: { r: 10, g: 20, b: 30 },
      },
    })
      .png()
      .toBuffer();

    const meta = await sharp(await cropToContent(generated, layout, 500)).metadata();

    expect([meta.width, meta.height]).toEqual([500, 1000]);
  });
});
