import posthog from 'posthog-js'

// Product analytics (PostHog). Everything here is a no-op until
// NEXT_PUBLIC_POSTHOG_KEY is set. Never send CV or job text: only event
// names, ids, scores and plan names.

export const analyticsEnabled = Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY)

type Props = Record<string, string | number | boolean | null | undefined>

export function track(event: string, props?: Props) {
  if (!analyticsEnabled || typeof window === 'undefined') return
  posthog.capture(event, props)
}

// Links events to the Supabase user id (not their email).
export function identifyUser(userId: string) {
  if (!analyticsEnabled || typeof window === 'undefined') return
  if (posthog.get_distinct_id() !== userId) posthog.identify(userId)
}

export function resetAnalytics() {
  if (!analyticsEnabled || typeof window === 'undefined') return
  posthog.reset()
}
