import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  prisma: {
    creditRequest: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
    },
    user: { update: vi.fn() },
    $transaction: vi.fn(),
  },
}));

vi.mock('@/src/lib/prisma', () => ({ prisma: mocks.prisma }));

import { createCreditRequest, resolveCreditRequest } from '@/src/services/credits';

describe('credit requests', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.prisma.$transaction.mockImplementation(
      (callback: (tx: typeof mocks.prisma) => unknown) =>
        callback(mocks.prisma),
    );
  });

  it('allows one pending request per user', async () => {
    mocks.prisma.creditRequest.findFirst.mockResolvedValue({ id: 'r1' });

    await expect(
      createCreditRequest({ userId: 'u1', requested: 5 }),
    ).rejects.toMatchObject({ status: 409, code: 'CREDIT_REQUEST_PENDING' });
    expect(mocks.prisma.creditRequest.create).not.toHaveBeenCalled();
  });

  it('adds the amount the admin chose, not the amount requested', async () => {
    mocks.prisma.creditRequest.findUnique.mockResolvedValue({
      userId: 'u1',
      status: 'pending',
    });
    mocks.prisma.creditRequest.updateMany.mockResolvedValue({ count: 1 });

    await expect(
      resolveCreditRequest({ requestId: 'r1', action: 'approve', amount: 10 }),
    ).resolves.toEqual({ grantedAmount: 10 });

    expect(mocks.prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { credits: { increment: 10 } },
    });
  });

  it('grants nothing when rejecting', async () => {
    mocks.prisma.creditRequest.findUnique.mockResolvedValue({
      userId: 'u1',
      status: 'pending',
    });
    mocks.prisma.creditRequest.updateMany.mockResolvedValue({ count: 1 });

    await resolveCreditRequest({ requestId: 'r1', action: 'reject' });

    expect(mocks.prisma.user.update).not.toHaveBeenCalled();
  });

  it('refuses to grant a request that was already handled', async () => {
    mocks.prisma.creditRequest.findUnique.mockResolvedValue({
      userId: 'u1',
      status: 'approved',
    });
    mocks.prisma.creditRequest.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      resolveCreditRequest({ requestId: 'r1', action: 'approve', amount: 3 }),
    ).rejects.toMatchObject({ status: 409, code: 'CREDIT_REQUEST_RESOLVED' });
    expect(mocks.prisma.user.update).not.toHaveBeenCalled();
  });
});
