// Error de aplicación que el servidor traduce a RFC 9457 (application/problem+json). Nunca lleva datos personales.
export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly errors?: { path: string; message: string }[];
  readonly retryAfter?: number;

  constructor(
    status: number,
    code: string,
    extra: { errors?: { path: string; message: string }[]; retryAfter?: number; message?: string } = {},
  ) {
    super(extra.message ?? code);
    this.status = status;
    this.code = code;
    this.errors = extra.errors;
    this.retryAfter = extra.retryAfter;
  }
}

export const notFound = () => new AppError(404, 'not_found');
export const unauthorized = () => new AppError(401, 'unauthorized');
