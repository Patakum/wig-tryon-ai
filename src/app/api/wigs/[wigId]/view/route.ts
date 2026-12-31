import { normalizeErrorToResponse } from '@/src/lib/api/errors';
import { ok } from '@/src/lib/api/http';
import { recordWigView } from '@/src/services/wig';

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ wigId: string }> },
) {
  try {
    const { wigId } = await params;
    await recordWigView(wigId);
    return ok({ recorded: true });
  } catch (error) {
    return normalizeErrorToResponse(error, 'Failed to record view');
  }
}
