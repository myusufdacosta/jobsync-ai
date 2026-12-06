import * as Sentry from '@sentry/nextjs'

// Sends a handled server error to Sentry (a no-op when SENTRY_DSN isn't set).
// Never pass CV or job text in `context`.
export function reportError(error: unknown, context?: Record<string, unknown>) {
  let err: Error
  if (error instanceof Error) err = error
  else if (error && typeof error === 'object' && 'message' in error) err = new Error(String(error.message))
  else err = new Error(String(error))
  Sentry.captureException(err, { extra: context })
}
