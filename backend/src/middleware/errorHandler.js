import { env } from '../config/env.js';

/**
 * Custom operational HTTP error so controllers and middleware can return clean status codes.
 */
export class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = true;
  }
}

/**
 * Handles requests to undefined API routes.
 */
export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `Route not found: ${req.method} ${req.originalUrl}`,
    },
  });
}

/**
 * Global error handler that avoids leaking stack traces or secrets in production.
 */
export function errorHandler(err, req, res, _next) {
  const statusCode = err.statusCode || 500;
  const code = err.code || 'INTERNAL_ERROR';
  const message =
    err.isOperational || env.nodeEnv === 'development'
      ? err.message
      : 'An unexpected server error occurred.';

  if (env.nodeEnv !== 'test') {
    console.error(`[Findora API Error] ${statusCode} (${code}):`, err.message);
  }

  res.status(statusCode).json({
    success: false,
    error: {
      code,
      message,
    },
  });
}
