import { withSentryConfig } from '@sentry/nextjs/config'

// PostHog region host, e.g. https://eu.i.posthog.com (default) or https://us.i.posthog.com
const posthogHost = (process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://eu.i.posthog.com').replace(/\/$/, '')
const posthogAssets = posthogHost.replace('.i.posthog.com', '-assets.i.posthog.com')

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Load unpdf from node_modules at runtime instead of bundling it, so the
  // deployed PDF parser runs exactly the code the tests exercise.
  serverExternalPackages: ['unpdf'],

  // Analytics go through our own domain so ad blockers don't drop them.
  async rewrites() {
    return [
      { source: '/ingest/static/:path*', destination: `${posthogAssets}/static/:path*` },
      { source: '/ingest/:path*', destination: `${posthogHost}/:path*` },
    ]
  },
  // PostHog's API paths end in a slash.
  skipTrailingSlashRedirect: true,
};

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  telemetry: false,
  // Readable stack traces need source maps uploaded, which needs the token.
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN },
  widenClientFileUpload: true,
});
