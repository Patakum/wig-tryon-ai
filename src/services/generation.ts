import OpenAI, { toFile } from 'openai';
import type { PrismaClient } from '@prisma/client';
import sharp from 'sharp';
import { prisma } from '@/src/lib/prisma';
import {
  fetchStoredImageBuffer,
  uploadGeneration,
} from '@/src/lib/cloudinary-utils';
import { throwApiError } from '@/src/lib/api/errors';
import { getWigOrThrow } from '@/src/services/wig';
import { getPhotoForViewer } from '@/src/services/photo';
import { isFakeProviders } from '@/src/lib/fake-providers';
import { segmentFace, segmentHair } from '@/src/lib/replicate';
import {
  buildCanvasImage,
  buildCompositeMask,
  buildWigZone,
  compositeHairOntoOriginal,
  computeCanvasLayout,
  cropGeneratedToContent,
  fetchWithRetry,
  loadBinaryMask,
  orientImage,
  resizeToContent,
  toCanvasMask,
  toOpenAiMask,
} from '@/src/lib/mask-utils';
import { requireOwner } from '@/src/services/ownership';
import { PENDING_TIMEOUT_MS } from '@/src/services/generation-limits';
import type { ViewerIdentity } from '@/src/types/viewer';

type GenerationCreationAccess = {
  canCreateGeneration: boolean;
  requiresLoginToGenerateAgain: boolean;
  message: string | null;
};

type GenerationDb = Pick<PrismaClient, 'generation'>;

const DAILY_WINDOW_MS = 24 * 60 * 60 * 1000;
const DEFAULT_DAILY_LIMIT = 3;

function getDailyGenerationLimit(): number {
  const parsed = Number.parseInt(process.env.GENERATION_DAILY_LIMIT ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_DAILY_LIMIT;
}

async function toJpegDataUri(image: Buffer): Promise<string> {
  const jpeg = await sharp(image).jpeg({ quality: 90 }).toBuffer();
  return `data:image/jpeg;base64,${jpeg.toString('base64')}`;
}

function getOpenAiClient(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    throwApiError(
      500,
      'OPENAI_MISCONFIGURED',
      'OpenAI API key not configured. Set OPENAI_API_KEY.',
    );
  }

  return new OpenAI({ apiKey });
}

export async function getGenerationForViewer(
  generationId: string,
  viewer: ViewerIdentity,
) {
  const generation = await prisma.generation.findUnique({
    where: { id: generationId },
  });

  if (!generation || generation.deletedAt) {
    throwApiError(404, 'NOT_FOUND', 'Generation not found');
  }

  requireOwner(generation, viewer);

  return generation;
}

export async function createFeedbackForGeneration(params: {
  generationId: string;
  viewer: ViewerIdentity;
  message: string;
}) {
  const userId = params.viewer.userId;

  if (!userId) {
    throwApiError(401, 'UNAUTHORIZED', 'Sign in to leave feedback');
  }

  const generation = await prisma.generation.findUnique({
    where: { id: params.generationId },
    select: { userId: true, guestSessionId: true, deletedAt: true },
  });

  if (!generation || generation.deletedAt) {
    throwApiError(404, 'NOT_FOUND', 'Generation not found');
  }

  requireOwner(generation, params.viewer);

  return prisma.feedback.upsert({
    where: { generationId: params.generationId },
    create: { generationId: params.generationId, userId, message: params.message },
    update: { message: params.message },
  });
}

export type GenerationFailureReason = 'quota' | 'timeout' | 'error';

// Provider credits running out needs the admin's attention, so it gets its
// own reason; the match mirrors the billing check in the API error handler.
export function classifyGenerationFailure(err: unknown): GenerationFailureReason {
  const code = (err as { code?: unknown } | null)?.code;
  const message = (err instanceof Error ? err.message : String(err)).toLowerCase();

  if (
    code === 'insufficient_quota' ||
    message.includes('insufficient_quota') ||
    message.includes('billing')
  ) {
    return 'quota';
  }

  return 'error';
}

// Status for the polling client. A job stuck past the timeout is closed here
// too, so the customer is told promptly instead of waiting indefinitely.
export async function getGenerationStatus(
  generationId: string,
  viewer: ViewerIdentity,
) {
  const generation = await getGenerationForViewer(generationId, viewer);

  if (
    generation.status === 'pending' &&
    generation.createdAt.getTime() < Date.now() - PENDING_TIMEOUT_MS
  ) {
    await prisma.generation.updateMany({
      where: { id: generationId, status: 'pending' },
      data: { status: 'failed', failureReason: 'timeout' },
    });

    return { status: 'failed', failureReason: 'timeout' };
  }

  return {
    status: generation.status,
    failureReason: generation.failureReason ?? null,
  };
}

export async function getFeedbackMessage(
  generationId: string,
): Promise<string> {
  const feedback = await prisma.feedback.findUnique({
    where: { generationId },
    select: { message: true },
  });

  return feedback?.message ?? '';
}

export async function createPendingGeneration(params: {
  photoId: string;
  wigId: string;
  viewer: ViewerIdentity;
}) {
  const [photo] = await Promise.all([
    getPhotoForViewer(params.photoId, params.viewer),
    getWigOrThrow(params.wigId),
  ]);

  // Serialize check-and-create per owner so double taps and concurrent
  // requests cannot both pass the allowance check.
  const lockKey = params.viewer.userId ?? params.viewer.guestSessionId ?? '';

  const generation = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

    const generationAccess = await getGenerationCreationAccess(
      params.viewer,
      tx,
    );
    if (!generationAccess.canCreateGeneration) {
      if (generationAccess.requiresLoginToGenerateAgain) {
        throwApiError(
          409,
          'GENERATION_LOGIN_REQUIRED',
          generationAccess.message ?? 'To generate again, please sign in.',
        );
      }

      throwApiError(
        409,
        'GENERATION_LIMIT_REACHED',
        generationAccess.message ??
          'This account already has a pending generation.',
      );
    }

    return tx.generation.create({
      data: {
        userId: photo.userId,
        guestSessionId: photo.userId ? null : photo.guestSessionId,
        photoId: params.photoId,
        wigId: params.wigId,
        status: 'pending',
      },
    });
  });

  return { generationId: generation.id };
}

export async function getGenerationCreationAccess(
  viewer: ViewerIdentity,
  db: GenerationDb = prisma,
): Promise<GenerationCreationAccess> {
  const owner = viewer.userId
    ? { userId: viewer.userId }
    : viewer.guestSessionId
      ? { guestSessionId: viewer.guestSessionId }
      : null;

  if (!owner) {
    return {
      canCreateGeneration: false,
      requiresLoginToGenerateAgain: true,
      message: 'Please sign in to generate a new image.',
    };
  }

  // A job whose worker died would otherwise block its owner forever.
  await db.generation.updateMany({
    where: {
      ...owner,
      status: 'pending',
      createdAt: { lt: new Date(Date.now() - PENDING_TIMEOUT_MS) },
    },
    data: { status: 'failed', failureReason: 'timeout' },
  });

  if (viewer.userId) {
    const pendingGeneration = await db.generation.findFirst({
      where: { userId: viewer.userId, status: 'pending' },
      select: { id: true },
    });

    if (pendingGeneration) {
      return {
        canCreateGeneration: false,
        requiresLoginToGenerateAgain: false,
        message: 'You already have a generation in progress.',
      };
    }

    const dailyLimit = getDailyGenerationLimit();
    const completedToday = await db.generation.count({
      where: {
        userId: viewer.userId,
        status: 'completed',
        createdAt: { gt: new Date(Date.now() - DAILY_WINDOW_MS) },
      },
    });

    if (completedToday >= dailyLimit) {
      return {
        canCreateGeneration: false,
        requiresLoginToGenerateAgain: false,
        message: `You reached the daily limit of ${dailyLimit} generations. Try again tomorrow.`,
      };
    }

    return {
      canCreateGeneration: true,
      requiresLoginToGenerateAgain: false,
      message: null,
    };
  }

  // Failed generations refund the guest allowance.
  const existingGuestGeneration = await db.generation.findFirst({
    where: {
      guestSessionId: viewer.guestSessionId,
      status: { not: 'failed' },
    },
    select: { id: true },
  });

  if (existingGuestGeneration) {
    return {
      canCreateGeneration: false,
      requiresLoginToGenerateAgain: true,
      message:
        'You already used your guest generation. Sign in to generate again.',
    };
  }

  return {
    canCreateGeneration: true,
    requiresLoginToGenerateAgain: false,
    message: null,
  };
}

// Stand-in for the OpenAI pipeline in the end-to-end suite (see
// fake-providers.ts). Wig names starting with [fail] or [quota] simulate a
// provider failure or exhausted credits.
async function runFakeGeneration(generationId: string): Promise<void> {
  const generation = await prisma.generation.findUnique({
    where: { id: generationId },
    select: { wig: { select: { name: true } } },
  });

  try {
    const delay = Number(process.env.E2E_FAKE_GENERATION_DELAY_MS ?? 1500);
    await new Promise((resolve) => setTimeout(resolve, delay));

    const wigName = generation?.wig.name ?? '';
    if (wigName.startsWith('[quota]')) {
      throw new Error('429 insufficient_quota');
    }
    if (wigName.startsWith('[fail]')) {
      throw new Error('fake provider failure');
    }

    const jpeg = await sharp({
      create: {
        width: 1024,
        height: 1024,
        channels: 3,
        background: { r: 180, g: 120, b: 90 },
      },
    })
      .jpeg()
      .toBuffer();
    const { secureUrl, publicId } = await uploadGeneration(
      `data:image/jpeg;base64,${jpeg.toString('base64')}`,
    );

    await prisma.generation.update({
      where: { id: generationId },
      data: {
        resultImageUrl: secureUrl,
        resultPublicId: publicId,
        failureReason: null,
        status: 'completed',
      },
    });
  } catch (err) {
    await prisma.generation.update({
      where: { id: generationId },
      data: { status: 'failed', failureReason: classifyGenerationFailure(err) },
    });
    throw err;
  }
}

export async function runGeneration(generationId: string): Promise<void> {
  if (isFakeProviders()) {
    return runFakeGeneration(generationId);
  }

  const openai = getOpenAiClient();

  const generation = await prisma.generation.findUnique({
    where: { id: generationId },
  });

  if (!generation) {
    throw new Error(`Generation not found: ${generationId}`);
  }

  const [photo, wig] = await Promise.all([
    prisma.photo.findUnique({ where: { id: generation.photoId } }),
    prisma.wig.findUnique({ where: { id: generation.wigId } }),
  ]);

  if (!photo || !wig) {
    await prisma.generation.update({
      where: { id: generationId },
      data: { status: 'failed', failureReason: 'error' },
    });
    throw new Error('Photo or wig not found for generation');
  }

  try {
    // The selfie is a private asset, so it is fetched with a server-signed
    // URL and never handed to a third party by link.
    const [selfieBuffer, wigResponse] = await Promise.all([
      fetchStoredImageBuffer({
        imageUrl: photo.imageUrl,
        publicId: photo.imagePublicId,
      }),
      fetchWithRetry(wig.imageUrl),
    ]);

    if (!wigResponse.ok) {
      throw new Error('Failed to fetch images for generation.');
    }

    const wigRaw = await wigResponse.arrayBuffer();

    // Segmentation sees the oriented photo (as bytes, never as a link). There is
    // deliberately no geometric fallback: guessing the hair region blanked faces
    // on tall photos. A failed segmentation fails the generation instead.
    // The calls run one after another: low-credit Replicate accounts are
    // limited to a burst of one request.
    const oriented = await orientImage(selfieBuffer);
    const layout = computeCanvasLayout(oriented.width, oriented.height);
    const contentBuffer = await resizeToContent(oriented.buffer, layout);
    const contentJpegUri = await toJpegDataUri(contentBuffer);

    const hairOldUrl = await segmentHair(contentJpegUri);
    const faceUrl = await segmentFace(contentJpegUri);
    const [hairOld, face] = await Promise.all([
      loadBinaryMask(hairOldUrl, layout),
      loadBinaryMask(faceUrl, layout),
    ]);

    // The editable area comes from the face, not from the old hair, so a long
    // wig fits on short hair and braids do not limit the new style.
    const { zone, reach, protect } = await buildWigZone({
      hairOld,
      face,
      layout,
    });

    const [canvasBuffer, editMask, wigPng] = await Promise.all([
      buildCanvasImage(contentBuffer, layout),
      toCanvasMask(zone, layout).then((mask) => toOpenAiMask(mask, layout)),
      sharp(Buffer.from(wigRaw))
        .rotate()
        .resize(1024, 1024, { fit: 'inside', withoutEnlargement: true })
        .png()
        .toBuffer(),
    ]);

    const [selfieFile, wigFile, maskFile] = await Promise.all([
      toFile(canvasBuffer, 'selfie.png', { type: 'image/png' }),
      toFile(wigPng, 'wig.png', { type: 'image/png' }),
      toFile(editMask, 'mask.png', { type: 'image/png' }),
    ]);

    const prompt = `Image 1 is a photo of a person. Image 2 is a reference wig.
Edit only the transparent (masked) area of image 1: remove the person's current hair completely and put the exact hairstyle from image 2 on them,
matching its color, length, volume, texture, parting and fringe/bangs. The transparent area is the room the new hairstyle may occupy;
let the hair fall at its natural length from image 2, even if the person's current hair is shorter, longer, braided or tied up.
Wherever the new hairstyle does not cover the transparent area (for example where old, longer hair or braids used to be), fill it naturally
with the background, skin or clothing continuing from the surroundings of image 1. Never invent new clothing, accessories or objects.
Everything outside the mask must stay pixel-identical: the face, eyes, eyebrows, skin tone, facial hair, expression,
glasses, headwear, clothing and background. Do not change the person's identity or age.
The hairline must sit naturally on the forehead and the hair must follow the person's head position, with lighting and shadows matching image 1.
Photorealistic result.`;
    const response = await openai.images.edit({
      model: 'gpt-image-2',
      image: [selfieFile, wigFile],
      mask: maskFile,
      prompt,
      quality: 'medium',
      size: layout.size,
      output_format: 'png',
    });
    const base64 = response.data?.[0]?.b64_json;

    if (!base64) {
      throw new Error('OpenAI returned no image data.');
    }

    // Keep the model's hair but restore every other pixel from the original
    // photo. The new hair is located by segmenting the generated image.
    const generated = Buffer.from(base64, 'base64');
    const hairNewUrl = await segmentHair(
      await toJpegDataUri(await cropGeneratedToContent(generated, layout)),
    );
    const hairNew = await loadBinaryMask(hairNewUrl, layout);
    const compositeMask = await buildCompositeMask({
      hairOld,
      hairNew,
      reach,
      protect,
      layout,
    });

    const finalImage = await compositeHairOntoOriginal({
      original: contentBuffer,
      generated,
      hairGray: await toCanvasMask(compositeMask, layout),
      layout,
      outputWidth: Math.min(layout.contentWidth, oriented.width),
    });

    const { secureUrl: resultUrl, publicId: resultPublicId } =
      await uploadGeneration(
        `data:image/jpeg;base64,${finalImage.toString('base64')}`,
      );

    await prisma.generation.update({
      where: { id: generationId },
      data: {
        resultImageUrl: resultUrl,
        resultPublicId,
        failureReason: null,
        status: 'completed',
      },
    });
  } catch (err) {
    await prisma.generation.update({
      where: { id: generationId },
      data: { status: 'failed', failureReason: classifyGenerationFailure(err) },
    });
    throw err;
  }
}

export async function generateTryOn(params: {
  photoId: string;
  wigId: string;
  viewer: ViewerIdentity;
}) {
  const { generationId } = await createPendingGeneration(params);
  await runGeneration(generationId);
  return { generationId };
}
