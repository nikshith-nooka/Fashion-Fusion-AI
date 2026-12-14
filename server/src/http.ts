// The response envelope, errors, and the pagination query every list route shares.
//   success: { ok: true, data, meta? }      failure: { ok: false, error: { code, message, details? }, requestId }
import { z } from 'zod';

export class AppError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

export const ok = <T>(data: T, meta?: Record<string, unknown>) => ({ ok: true as const, data, ...(meta ? { meta } : {}) });

export const notFound = (what = 'Not found') => new AppError(404, 'not_found', what);

export const Page = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.coerce.number().int().positive().optional().describe('`meta.nextCursor` from the previous page'),
});
