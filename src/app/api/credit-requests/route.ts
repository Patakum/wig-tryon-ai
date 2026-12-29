import { requireSessionUser } from '@/src/lib/api/auth';
import { normalizeErrorToResponse } from '@/src/lib/api/errors';
import { ok } from '@/src/lib/api/http';
import { creditRequestSchema, parseJsonBody } from '@/src/lib/api/parse';
import { createCreditRequest } from '@/src/services/credits';

export async function POST(req: Request) {
  try {
    const user = await requireSessionUser();
    const { amount, message } = await parseJsonBody(req, creditRequestSchema);

    const request = await createCreditRequest({
      userId: user.id,
      requested: amount,
      message,
    });

    return ok({ id: request.id }, 201);
  } catch (error: unknown) {
    return normalizeErrorToResponse(error, 'Failed to send credit request');
  }
}
