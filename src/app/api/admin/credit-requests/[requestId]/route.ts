import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/src/lib/api/auth';
import { normalizeErrorToResponse } from '@/src/lib/api/errors';
import { ok } from '@/src/lib/api/http';
import { parseJsonBody, resolveCreditRequestSchema } from '@/src/lib/api/parse';
import { resolveCreditRequest } from '@/src/services/credits';

type RouteContext = { params: Promise<{ requestId: string }> };

export async function PATCH(req: Request, context: RouteContext) {
  try {
    await requireAdmin();
    const { requestId } = await context.params;
    const body = await parseJsonBody(req, resolveCreditRequestSchema);

    const result = await resolveCreditRequest({
      requestId,
      action: body.action,
      amount: body.action === 'approve' ? body.amount : undefined,
    });

    revalidatePath('/admin');
    revalidatePath('/admin/credits');

    return ok(result);
  } catch (error: unknown) {
    return normalizeErrorToResponse(error, 'Failed to update credit request');
  }
}
