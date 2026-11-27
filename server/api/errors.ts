import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { ErrorBody, ErrorCode } from '../../shared/types.js';

export class ApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode;

  constructor(status: number, code: ErrorCode, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export const invalidParameter = (message: string) => new ApiError(400, 'INVALID_PARAMETER', message);

export function isApiError(err: unknown): err is ApiError {
  return err instanceof ApiError;
}

export function toErrorBody(err: ApiError): ErrorBody {
  return { error: { code: err.code, message: err.message } };
}

/** Unknown /api/* paths get the shared error format too, never the HTML page. */
export const apiNotFound: RequestHandler = (req, _res, next) => {
  next(new ApiError(404, 'NOT_FOUND', `No API route for ${req.method} ${req.originalUrl}`));
};

/**
 * Every API error uses the same body shape and is never cached, so a
 * temporary upstream failure can't get pinned in a CDN. Unexpected errors are
 * logged and returned as a generic 500 (no internals leak to the client).
 */
export const apiErrorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const apiError = isApiError(err) ? err : new ApiError(500, 'INTERNAL_ERROR', 'Internal server error');
  if (!isApiError(err)) console.error(err);
  res.status(apiError.status).set('Cache-Control', 'no-store').json(toErrorBody(apiError));
};
