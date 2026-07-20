import { SupabaseClient } from '@supabase/supabase-js'

const FREE_MONTHLY_LIMIT = 3

export async function checkFreeLimit(
  supabase: SupabaseClient,
  userId: string
): Promise<{ allowed: boolean; isPro: boolean; used: number; limit: number }> {
  // 1. Is this user on an active Pro subscription? If so, no limit applies.
  const { data: subscription } = await supabase
    .from('subscriptions')
    .select('status, plan')
    .eq('user_id', userId)
    .single()

  const isPro = subscription?.plan === 'pro' && subscription?.status === 'active'

  if (isPro) {
    return { allowed: true, isPro: true, used: 0, limit: Infinity }
  }

  // 2. Free tier: count analyses created since the start of this calendar month.
  const startOfMonth = new Date()
  startOfMonth.setDate(1)
  startOfMonth.setHours(0, 0, 0, 0)

  const { count } = await supabase
    .from('analyses')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', startOfMonth.toISOString())

  const used = count ?? 0

  return {
    allowed: used < FREE_MONTHLY_LIMIT,
    isPro: false,
    used,
    limit: FREE_MONTHLY_LIMIT,
  }
}
