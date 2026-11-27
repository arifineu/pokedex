// Types shared by the BFF (/api/*) and the React app.
// Response DTOs are added with their endpoints (batches 3–5).

export type ErrorCode =
  | 'INVALID_PARAMETER'
  | 'POKEMON_NOT_FOUND'
  | 'UPSTREAM_ERROR'
  | 'UPSTREAM_TIMEOUT'
  | 'NOT_FOUND'
  | 'INTERNAL_ERROR';

/** Every API error response has this body. */
export interface ErrorBody {
  error: { code: ErrorCode; message: string };
}
