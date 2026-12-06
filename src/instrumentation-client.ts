import * as Sentry from '@sentry/nextjs'
import posthog from 'posthog-js'
import { sentryOptions, SENTRY_TUNNEL_PATH } from './sentry-options'

// Error tracking in the browser (no-op without NEXT_PUBLIC_SENTRY_DSN).
Sentry.init({ ...sentryOptions, tunnel: { path: SENTRY_TUNNEL_PATH } })
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart

// Product analytics (no-op without NEXT_PUBLIC_POSTHOG_KEY). Only page views
// and the named events in src/lib/analytics.ts: no autocapture and no
// session recording, so nothing typed into the CV or job boxes is sent.
const posthogKey = process.env.NEXT_PUBLIC_POSTHOG_KEY
if (posthogKey) {
  posthog.init(posthogKey, {
    api_host: '/ingest', // proxied in next.config.js so ad blockers don't skew the numbers
    ui_host: process.env.NEXT_PUBLIC_POSTHOG_HOST?.includes('us.') ? 'https://us.posthog.com' : 'https://eu.posthog.com',
    capture_pageview: 'history_change',
    capture_pageleave: true,
    autocapture: false,
    disable_session_recording: true,
    person_profiles: 'identified_only',
  })
}
