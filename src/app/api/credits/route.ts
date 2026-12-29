import { getOptionalViewer } from '@/src/lib/api/auth';
import { normalizeErrorToResponse } from '@/src/lib/api/errors';
import { ok } from '@/src/lib/api/http';
import { getCreditBalance } from '@/src/services/credits';

export async function GET() {
  try {
    const viewer = await getOptionalViewer();

    return ok(await getCreditBalance(viewer));
  } catch (error: unknown) {
    return normalizeErrorToResponse(error, 'Failed to load credits');
  }
}
