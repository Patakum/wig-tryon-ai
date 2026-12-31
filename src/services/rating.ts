import { prisma } from '@/src/lib/prisma';
import { getWigOrThrow } from '@/src/services/wig';

export type WigRatingSummary = {
  average: number | null;
  count: number;
  mine: number | null;
};

export async function getWigRating(
  wigId: string,
  userId?: string,
): Promise<WigRatingSummary> {
  const [totals, own] = await Promise.all([
    prisma.wigRating.aggregate({
      where: { wigId },
      _avg: { stars: true },
      _count: true,
    }),
    userId
      ? prisma.wigRating.findUnique({
          where: { userId_wigId: { userId, wigId } },
          select: { stars: true },
        })
      : null,
  ]);

  return {
    average: totals._avg.stars,
    count: totals._count,
    mine: own?.stars ?? null,
  };
}

export async function rateWig(userId: string, wigId: string, stars: number) {
  await getWigOrThrow(wigId);

  await prisma.wigRating.upsert({
    where: { userId_wigId: { userId, wigId } },
    create: { userId, wigId, stars },
    update: { stars },
  });

  return getWigRating(wigId, userId);
}
