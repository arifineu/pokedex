import { z } from 'zod';
import { invalidParameter } from './errors.js';

const NAME_RE = /^[a-z0-9-]+$/i;
const POSITIVE_INT_RE = /^[1-9]\d*$/;

/** A positive integer id, or a name matching [a-z0-9-] (case-insensitive). Output is lowercased. */
export const idOrNameParam = z
  .string()
  .trim()
  .refine((v) => v.length <= 64 && (/^\d+$/.test(v) ? POSITIVE_INT_RE.test(v) : NAME_RE.test(v)), {
    message: 'must be a positive integer or a name matching [a-z0-9-]',
  })
  .transform((v) => v.toLowerCase());

/** Parse or throw a 400 INVALID_PARAMETER ApiError. */
export function parse<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const field = issue?.path.length ? issue.path.join('.') : 'parameter';
  throw invalidParameter(`${field}: ${issue?.message ?? 'invalid value'}`);
}
