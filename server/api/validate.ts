import { z } from 'zod';
import { IMAGE_WIDTHS, type ImageWidth } from '../../shared/images.js';
import { invalidParameter } from './errors.js';

const NAME_RE = /^[a-z0-9-]+$/i;
const POSITIVE_INT_RE = /^[1-9]\d*$/;

/** A decimal integer string (no "1e1", "0x10", "1.5", "") bounded to [min, max]. */
const intParam = (min: number, max = Number.MAX_SAFE_INTEGER) =>
  z
    .string()
    .regex(/^-?\d+$/, 'must be an integer')
    .transform(Number)
    .pipe(z.number().int().min(min).max(max));

/** GET /api/pokemon: limit 1–50 (default 20), offset ≥ 0 (default 0). */
export const listQuery = z.object({
  limit: intParam(1, 50).default(20),
  offset: intParam(0).default(0),
});

/** GET /api/pokemon/batch: 1–6 unique positive ints, first-seen order. */
export const batchQuery = z.object({
  ids: z
    .string({ error: 'is required' })
    .transform((raw, ctx) => {
      const parts = raw.split(',').map((s) => s.trim());
      if (parts.some((p) => !POSITIVE_INT_RE.test(p))) {
        ctx.addIssue({ code: 'custom', message: 'must be a comma-separated list of positive integers' });
        return z.NEVER;
      }
      return [...new Set(parts.map(Number))];
    })
    .pipe(z.array(z.number()).min(1).max(6, 'at most 6 unique ids')),
});

/** GET /api/search: q trimmed + lowercased, ≥ 2 chars; limit 1–20 (default 10). */
export const searchQuery = z.object({
  q: z
    .string({ error: 'is required' })
    .transform((v) => v.trim().toLowerCase())
    .pipe(z.string().min(2, 'must be at least 2 characters').max(50)),
  limit: intParam(1, 20).default(10),
});

/** A positive integer id, or a name matching [a-z0-9-] (case-insensitive). Output is lowercased. */
export const idOrNameParam = z
  .string()
  .trim()
  .refine((v) => v.length <= 64 && (/^\d+$/.test(v) ? POSITIVE_INT_RE.test(v) : NAME_RE.test(v)), {
    message: 'must be a positive integer or a name matching [a-z0-9-]',
  })
  .transform((v) => v.toLowerCase());

/** GET /api/images/pokemon/:id */
export const imageParams = z.object({
  id: z.string().regex(POSITIVE_INT_RE, 'must be a positive integer').transform(Number),
});

/** `w` ∈ {96, 200, 475}; defaults to 200. */
export const imageQuery = z.object({
  w: intParam(1)
    .refine((w): w is ImageWidth => (IMAGE_WIDTHS as readonly number[]).includes(w), {
      message: `must be one of ${IMAGE_WIDTHS.join(', ')}`,
    })
    .default(200),
});

/** Parse or throw a 400 INVALID_PARAMETER ApiError. */
export function parse<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const field = issue?.path.length ? issue.path.join('.') : 'parameter';
  throw invalidParameter(`${field}: ${issue?.message ?? 'invalid value'}`);
}
