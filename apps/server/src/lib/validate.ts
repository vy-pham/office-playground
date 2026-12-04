import type { z } from 'zod';
import { AppError } from './errors';

export function parse<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new AppError('VALIDATION_FAILED', 'Request validation failed', result.error.issues);
  }
  return result.data;
}
