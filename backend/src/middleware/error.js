import { ZodError } from 'zod';
import { AppError } from '../utils/AppError.js';

export const notFound = (req, _res, next) => next(new AppError(404, 'NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found`));

export function errorHandler(err, _req, res, _next) {
  let status = 500, code = 'SERVER_ERROR', message = 'Something went wrong on our side.', details;

  if (err instanceof ZodError) {
    status = 400; code = 'VALIDATION_ERROR'; message = 'Please fix the highlighted fields.';
    details = {};
    for (const issue of err.issues) {
      const key = issue.path.join('.') || '_form';
      if (!details[key]) details[key] = issue.message;
    }
  } else if (err instanceof AppError) {
    ({ status, code, message, details } = err);
  } else if (err.name === 'CastError') {
    status = 404; code = 'NOT_FOUND'; message = 'Resource not found.';
  } else if (err.code === 11000) {
    status = 409; code = 'DUPLICATE'; message = 'That value is already in use.';
    details = { email: 'An account with this email already exists.' };
  } else if (err.type === 'entity.too.large') {
    status = 413; code = 'PAYLOAD_TOO_LARGE'; message = 'Request is too large.';
  } else if (err.type === 'entity.parse.failed') {
    status = 400; code = 'BAD_JSON'; message = 'Malformed JSON body.';
  }

  if (status >= 500 && !(err instanceof AppError)) console.error(err); // expected AppErrors (e.g. AI not configured) are not noise
  res.status(status).json({ error: { code, message, details } });
}
