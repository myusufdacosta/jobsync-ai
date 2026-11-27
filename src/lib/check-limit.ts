import { SupabaseClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase-admin'

export type UsageClaim = {
  allowed: boolean
  isPro: boolean
  used: number
  limit: number
  usageId: string | null
}

// Atomically checks the free-tier limit and records one use. The check and
// the insert happen inside a single Postgres function under a per-user lock
// (see supabase/migrations/*_billing_and_quota.sql), so parallel requests
// can't all slip past the limit.
export async function claimAnalysisSlot(supabase: SupabaseClient): Promise<UsageClaim> {
  const { data, error } = await supabase.rpc('claim_analysis_slot')
  if (error) throw new Error('Could not check usage limit: ' + error.message)

  return {
    allowed: data.allowed,
    isPro: data.is_pro,
    used: data.used,
    limit: data.limit,
    usageId: data.usage_id,
  }
}

// Gives a use back when the analysis failed, so users aren't charged a
// free analysis for our errors. Users can't delete usage rows themselves.
export async function refundAnalysisSlot(usageId: string | null) {
  if (!usageId) return
  const { error } = await createAdminClient().from('usage_events').delete().eq('id', usageId)
  if (error) console.error('[usage] Failed to refund slot', usageId, error.message)
}
