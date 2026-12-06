import type { ErrorEvent } from '@sentry/nextjs'

// Shared Sentry settings. Error tracking is on only when the DSN is set.
// The DSN is not a secret (it's sent to browsers anyway).
export const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN

// Browser events go to our own domain at this path (so ad blockers don't
// drop them), and the server forwards them to Sentry.
export const SENTRY_TUNNEL_PATH = '/monitoring'

// CVs and job adverts travel in request bodies: never send those to Sentry.
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  if (event.request) {
    delete event.request.data
    delete event.request.cookies
  }
  return event
}

export const sentryOptions = {
  dsn: SENTRY_DSN,
  enabled: Boolean(SENTRY_DSN),
  environment: process.env.NEXT_PUBLIC_VERCEL_ENV || process.env.NODE_ENV,
  tracesSampleRate: 0.1,
  sendDefaultPii: false,
  beforeSend: scrubEvent,
}
