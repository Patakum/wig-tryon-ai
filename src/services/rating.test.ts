import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  wigRating: { aggregate: vi.fn(), findUnique: vi.fn(), upsert: vi.fn() },
  getWigOrThrow: vi.fn(),
}));

vi.mock('@/src/lib/prisma', () => ({
  prisma: { wigRating: mocks.wigRating },
}));
vi.mock('@/src/services/wig', () => ({ getWigOrThrow: mocks.getWigOrThrow }));

import { getWigRating, rateWig } from './rating';

describe('wig ratings', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.wigRating.aggregate.mockResolvedValue({
      _avg: { stars: 4.5 },
      _count: 2,
    });
  });

  it('returns no personal rating for a guest', async () => {
    await expect(getWigRating('wig-a')).resolves.toEqual({
      average: 4.5,
      count: 2,
      mine: null,
    });
    expect(mocks.wigRating.findUnique).not.toHaveBeenCalled();
  });

  it('keeps one rating per user and returns the new summary', async () => {
    mocks.wigRating.findUnique.mockResolvedValue({ stars: 4 });

    await expect(rateWig('user-a', 'wig-a', 4)).resolves.toMatchObject({
      mine: 4,
    });
    expect(mocks.wigRating.upsert).toHaveBeenCalledWith({
      where: { userId_wigId: { userId: 'user-a', wigId: 'wig-a' } },
      create: { userId: 'user-a', wigId: 'wig-a', stars: 4 },
      update: { stars: 4 },
    });
  });

  it('does not rate an unavailable wig', async () => {
    mocks.getWigOrThrow.mockRejectedValue(new Error('unavailable'));

    await expect(rateWig('user-a', 'wig-a', 5)).rejects.toThrow('unavailable');
    expect(mocks.wigRating.upsert).not.toHaveBeenCalled();
  });
});
