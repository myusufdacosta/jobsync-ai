import * as Sentry from '@sentry/nextjs'
import { sentryOptions, SENTRY_TUNNEL_PATH } from './sentry-options'

Sentry.init({
  ...sentryOptions,
  integrations: [Sentry.serveTunnelIntegration({ path: SENTRY_TUNNEL_PATH })],
})
