import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  prisma: {
    $transaction: vi.fn(),
    photo: {
      updateMany: vi.fn(),
      findUnique: vi.fn(),
    },
    generation: {
      updateMany: vi.fn(),
    },
  },
}));

vi.mock('@/src/lib/prisma', () => ({
  prisma: mocks.prisma,
}));

import { transferGuestOwnershipToUser } from './photo';

describe('transferGuestOwnershipToUser', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.prisma.$transaction.mockImplementation(
      async (
        callback: (tx: {
          photo: {
            updateMany: typeof mocks.prisma.photo.updateMany;
          };
          generation: {
            updateMany: typeof mocks.prisma.generation.updateMany;
          };
        }) => Promise<unknown>,
      ) =>
        callback({
          photo: {
            updateMany: mocks.prisma.photo.updateMany,
          },
          generation: {
            updateMany: mocks.prisma.generation.updateMany,
          },
        }),
    );
  });

  it('moves guest-owned photos and generations to a signed-in user', async () => {
    mocks.prisma.photo.updateMany.mockResolvedValue({ count: 2 });
    mocks.prisma.generation.updateMany.mockResolvedValue({ count: 1 });

    await expect(
      transferGuestOwnershipToUser({
        userId: 'user-a',
        guestSessionId: 'guest-a',
      }),
    ).resolves.toEqual({
      transferredPhotoCount: 2,
      transferredGenerationCount: 1,
    });

    expect(mocks.prisma.photo.updateMany).toHaveBeenCalledWith({
      where: {
        userId: null,
        guestSessionId: 'guest-a',
      },
      data: {
        userId: 'user-a',
      },
    });
    expect(mocks.prisma.generation.updateMany).toHaveBeenCalledWith({
      where: {
        userId: null,
        guestSessionId: 'guest-a',
      },
      data: {
        userId: 'user-a',
      },
    });
    expect(mocks.prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('is idempotent when ownership is already transferred', async () => {
    mocks.prisma.photo.updateMany.mockResolvedValue({ count: 0 });
    mocks.prisma.generation.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      transferGuestOwnershipToUser({
        userId: 'user-a',
        guestSessionId: 'guest-a',
      }),
    ).resolves.toEqual({
      transferredPhotoCount: 0,
      transferredGenerationCount: 0,
    });
  });

  it('moves only unclaimed records so a shared browser does not block another account', async () => {
    mocks.prisma.photo.updateMany.mockResolvedValue({ count: 0 });
    mocks.prisma.generation.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      transferGuestOwnershipToUser({
        userId: 'user-b',
        guestSessionId: 'guest-a',
      }),
    ).resolves.toEqual({
      transferredPhotoCount: 0,
      transferredGenerationCount: 0,
    });

    expect(mocks.prisma.photo.updateMany).toHaveBeenCalledWith({
      where: { userId: null, guestSessionId: 'guest-a' },
      data: { userId: 'user-b' },
    });
    expect(mocks.prisma.generation.updateMany).toHaveBeenCalledWith({
      where: { userId: null, guestSessionId: 'guest-a' },
      data: { userId: 'user-b' },
    });
  });
});
