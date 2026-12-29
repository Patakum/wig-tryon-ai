import { prisma } from '@/src/lib/prisma';
import { throwApiError } from '@/src/lib/api/errors';
import type { ViewerIdentity } from '@/src/types/viewer';

export async function createCreditRequest(params: {
  userId: string;
  requested: number;
  message?: string;
}) {
  const existing = await prisma.creditRequest.findFirst({
    where: { userId: params.userId, status: 'pending' },
    select: { id: true },
  });

  if (existing) {
    throwApiError(
      409,
      'CREDIT_REQUEST_PENDING',
      'You already have a pending credit request.',
    );
  }

  return prisma.creditRequest.create({
    data: {
      userId: params.userId,
      requested: params.requested,
      message: params.message || null,
    },
  });
}

export async function hasPendingCreditRequest(userId: string) {
  const pending = await prisma.creditRequest.findFirst({
    where: { userId, status: 'pending' },
    select: { id: true },
  });

  return Boolean(pending);
}

export async function listPendingCreditRequests() {
  return prisma.creditRequest.findMany({
    where: { status: 'pending' },
    orderBy: { createdAt: 'asc' },
    include: { user: { select: { name: true, email: true, credits: true } } },
  });
}

export async function listRecentResolvedCreditRequests(limit = 20) {
  return prisma.creditRequest.findMany({
    where: { status: { not: 'pending' } },
    orderBy: { resolvedAt: 'desc' },
    take: limit,
    include: { user: { select: { name: true, email: true } } },
  });
}

// The admin decides the amount: it can be what was asked, more, or less.
export async function resolveCreditRequest(params: {
  requestId: string;
  action: 'approve' | 'reject';
  amount?: number;
}) {
  return prisma.$transaction(async (tx) => {
    const request = await tx.creditRequest.findUnique({
      where: { id: params.requestId },
      select: { userId: true, status: true },
    });

    if (!request) {
      throwApiError(404, 'NOT_FOUND', 'Credit request not found');
    }

    const grantedAmount = params.action === 'approve' ? params.amount ?? 0 : 0;

    // Guarded on status so two admins cannot both grant the same request.
    const { count } = await tx.creditRequest.updateMany({
      where: { id: params.requestId, status: 'pending' },
      data: {
        status: params.action === 'approve' ? 'approved' : 'rejected',
        grantedAmount,
        resolvedAt: new Date(),
      },
    });

    if (count === 0) {
      throwApiError(
        409,
        'CREDIT_REQUEST_RESOLVED',
        'This request was already handled.',
      );
    }

    if (grantedAmount > 0) {
      await tx.user.update({
        where: { id: request.userId },
        data: { credits: { increment: grantedAmount } },
      });
    }

    return { grantedAmount };
  });
}

export async function getCreditBalance(viewer: ViewerIdentity) {
  if (viewer.userId) {
    const user = await prisma.user.findUnique({
      where: { id: viewer.userId },
      select: { role: true, credits: true },
    });
    const unlimited = user?.role === 'admin';

    return {
      guest: false,
      unlimited,
      credits: unlimited ? null : (user?.credits ?? 0),
    };
  }

  // Failed generations do not use up the guest's single try.
  const used = viewer.guestSessionId
    ? await prisma.generation.findFirst({
        where: {
          guestSessionId: viewer.guestSessionId,
          status: { not: 'failed' },
        },
        select: { id: true },
      })
    : null;

  return { guest: true, unlimited: false, credits: used ? 0 : 1 };
}
