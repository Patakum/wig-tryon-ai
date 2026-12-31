import { requireSessionUser } from '@/src/lib/api/auth';
import { normalizeErrorToResponse } from '@/src/lib/api/errors';
import { ok } from '@/src/lib/api/http';
import {
  parseJsonBody,
  ratingSchema,
  requireRouteParam,
} from '@/src/lib/api/parse';
import { rateWig } from '@/src/services/rating';

type RouteContext = {
  params: Promise<{ wigId: string }>;
};

export async function PUT(req: Request, context: RouteContext) {
  try {
    const user = await requireSessionUser();
    const { wigId } = await context.params;
    const { stars } = await parseJsonBody(req, ratingSchema);

    return ok(
      await rateWig(
        user.id,
        requireRouteParam(wigId, 'No wigId provided'),
        stars,
      ),
    );
  } catch (error) {
    return normalizeErrorToResponse(error, 'Failed to save rating');
  }
}
