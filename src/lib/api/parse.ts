import { z } from 'zod';
import { throwApiError } from '@/src/lib/api/errors';

export const uploadBase64Schema = z.object({
  file: z
    .string()
    .min(1, 'No file provided')
    .refine((value) => value.startsWith('data:image'), {
      message: 'Invalid file: must be a data:image string',
    }),
  consent: z.literal(true, { error: 'Privacy policy consent is required' }),
});

export const generateRequestSchema = z.object({
  photoId: z.string().min(1, 'photoId is required'),
  wigId: z.string().min(1, 'wigId is required'),
});

export const feedbackSchema = z.object({
  generationId: z.string().min(1, 'generationId is required'),
  message: z
    .string()
    .trim()
    .min(1, 'message is required')
    .max(1000, 'message must be at most 1000 characters'),
});

export const favoriteSchema = z.object({
  wigId: z.string().min(1, 'wigId is required'),
});

export const ratingSchema = z.object({
  stars: z.number().int().min(1).max(5),
});

export const historyQuerySchema = z.object({
  cursor: z.string().min(1).optional(),
});

export { wigUpdateSchema } from '@/src/lib/wig-schema';

export const archiveWigSchema = z.object({
  archived: z.boolean(),
});

export const adminVisibilitySchema = z
  .object({
    adminCanSeeSelfie: z.boolean().optional(),
    adminCanSeeResult: z.boolean().optional(),
  })
  .refine(
    (value) =>
      value.adminCanSeeSelfie !== undefined ||
      value.adminCanSeeResult !== undefined,
    { message: 'Provide at least one setting' },
  );

export const movePhotoSchema = z.object({
  direction: z.enum(['up', 'down']),
});

export async function parseJsonBody<TSchema extends z.ZodTypeAny>(
  req: Request,
  schema: TSchema,
): Promise<z.infer<TSchema>> {
  const json = await req.json();
  return schema.parse(json);
}

export function getRequiredSearchParam(
  req: Request,
  key: string,
  message: string,
): string {
  const { searchParams } = new URL(req.url);
  const value = searchParams.get(key);

  if (!value) {
    throwApiError(400, 'BAD_REQUEST', message);
  }

  return value;
}

export function requireRouteParam(
  value: string | undefined,
  message: string,
): string {
  if (!value) {
    throwApiError(400, 'BAD_REQUEST', message);
  }

  return value;
}

export const wigFormSchema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  description: z.string().trim().optional(),
  price: z.preprocess(
    (val) => (val === '' || val == null ? null : Number(val)),
    z.number().positive('Price must be positive').nullable(),
  ),
  color: z.string().trim().optional(),
  length: z.string().trim().optional(),
  material: z.string().trim().optional(),
});

export type WigFormData = z.infer<typeof wigFormSchema>;

export function parseWigFormData(formData: FormData): WigFormData {
  const raw = {
    name: formData.get('name'),
    description: formData.get('description') ?? undefined,
    price: formData.get('price'),
    color: formData.get('color') ?? undefined,
    length: formData.get('length') ?? undefined,
    material: formData.get('material') ?? undefined,
  };
  const result = wigFormSchema.safeParse(raw);
  if (!result.success) {
    throwApiError(400, 'BAD_REQUEST', result.error.issues[0].message);
  }
  return result.data;
}

// Photos are only processed after the customer ticked the privacy consent box.
export function requireUploadConsent(formData: FormData): void {
  if (formData.get('consent') !== 'true') {
    throwApiError(
      400,
      'CONSENT_REQUIRED',
      'Privacy policy consent is required to upload a photo',
    );
  }
}

export function parseImageFormFile(formData: FormData): File {
  const file = formData.get('file');

  if (!(file instanceof File)) {
    throwApiError(400, 'BAD_REQUEST', 'No file provided');
  }

  if (!file.type.startsWith('image/')) {
    throwApiError(400, 'BAD_REQUEST', 'Invalid file');
  }

  return file;
}

export const creditRequestSchema = z.object({
  amount: z
    .number()
    .int('amount must be a whole number')
    .min(1, 'amount must be at least 1')
    .max(50, 'amount must be at most 50'),
  message: z
    .string()
    .trim()
    .max(500, 'message must be at most 500 characters')
    .optional(),
});

export const resolveCreditRequestSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('approve'),
    amount: z
      .number()
      .int('amount must be a whole number')
      .min(1, 'amount must be at least 1')
      .max(1000, 'amount must be at most 1000'),
  }),
  z.object({ action: z.literal('reject') }),
]);
