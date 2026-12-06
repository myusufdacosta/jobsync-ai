import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'
import { createAdminClient } from '@/lib/supabase-admin'
import { JOB_PASS, JOB_PASS_PRODUCT } from '@/lib/pricing'
import { reportError } from '@/lib/monitoring'

const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY!

type Admin = ReturnType<typeof createAdminClient>

// Only the Paystack payload fields this handler reads. Everything is optional
// because shapes differ between event types.
type PaystackData = {
  reference?: string
  amount?: number
  currency?: string
  metadata?: { user_id?: string; product?: string } | string | null
  customer?: { customer_code?: string; metadata?: { user_id?: string } | null }
  subscription_code?: string
  email_token?: string
  next_payment_date?: string
  paid?: boolean
  subscription?: { subscription_code?: string; next_payment_date?: string }
}
type PaystackEvent = { event?: string; data?: PaystackData }

// Supabase returns { error } instead of throwing. Turn it into a throw so a
// failed write produces a 500 and Paystack retries the event, instead of
// silently acknowledging it and letting the DB drift.
function check(result: { error: { message: string } | null }, what: string) {
  if (result.error) throw new Error(`${what}: ${result.error.message}`)
}

function verifySignature(rawBody: string, signature: string | null) {
  if (!signature) return false
  const expected = crypto.createHmac('sha512', PAYSTACK_SECRET_KEY).update(rawBody).digest('hex')
  const a = Buffer.from(signature, 'utf8')
  const b = Buffer.from(expected, 'utf8')
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

// Renewal charges and invoice events don't reliably carry the metadata from
// the first checkout, so fall back to the Paystack customer code we stored.
// Paystack usually sends metadata as an object, but it can arrive as a
// JSON string depending on how the transaction was created.
function metadataOf(data: PaystackData): { user_id?: string; product?: string } {
  const m = data?.metadata
  if (!m) return {}
  if (typeof m === 'string') {
    try {
      const parsed = JSON.parse(m)
      return parsed && typeof parsed === 'object' ? parsed : {}
    } catch {
      return {}
    }
  }
  return m
}

async function resolveUserId(supabase: Admin, data: PaystackData): Promise<string | null> {
  const fromMetadata = metadataOf(data).user_id ?? data?.customer?.metadata?.user_id
  if (fromMetadata) return fromMetadata

  const customerCode = data?.customer?.customer_code
  if (!customerCode) return null

  const { data: row, error } = await supabase
    .from('subscriptions')
    .select('user_id')
    .eq('paystack_customer_code', customerCode)
    .maybeSingle()
  check({ error }, 'lookup by customer code')
  return row?.user_id ?? null
}

export async function POST(request: NextRequest) {
  const rawBody = await request.text()

  if (!verifySignature(rawBody, request.headers.get('x-paystack-signature'))) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
  }

  let event: PaystackEvent
  try {
    event = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const supabase = createAdminClient()
  const data: PaystackData = event.data ?? {}
  const now = new Date().toISOString()

  try {
    switch (event.event) {
      // First checkout and every renewal.
      case 'charge.success': {
        // Once-off job hunt pass: record it and leave the subscription alone.
        if (metadataOf(data).product === JOB_PASS_PRODUCT) {
          const userId = metadataOf(data).user_id
          if (!userId || !data.reference) {
            console.warn('[paystack] job pass charge with no user or reference', data?.reference)
            break
          }
          if ((data.amount ?? 0) < JOB_PASS.cents || (data.currency && data.currency !== 'ZAR')) {
            console.warn('[paystack] job pass charge with unexpected amount', data.reference, data.amount, data.currency)
            reportError(new Error('Job pass charge with unexpected amount'), { reference: data.reference, amount: data.amount, currency: data.currency })
            break
          }
          check(
            await supabase.rpc('record_job_pass', {
              p_user_id: userId,
              p_reference: data.reference,
              p_amount: data.amount,
              p_days: JOB_PASS.days,
            }),
            'record_job_pass'
          )
          break
        }

        const userId = await resolveUserId(supabase, data)
        if (!userId) {
          console.warn('[paystack] charge.success with no resolvable user', data?.reference)
          break
        }

        check(
          await supabase.from('subscriptions').upsert({
            user_id: userId,
            paystack_customer_code: data.customer?.customer_code,
            status: 'active',
            plan: 'pro',
            updated_at: now,
          }, { onConflict: 'user_id' }),
          'charge.success upsert'
        )
        break
      }

      // Fired when Paystack creates the recurring subscription record.
      // Also carries the email_token, which is required later to cancel
      // the subscription via the API — save it now, there's no other
      // easy way to retrieve it after the fact.
      case 'subscription.create': {
        const userId = await resolveUserId(supabase, data)
        if (!userId) {
          console.warn('[paystack] subscription.create with no resolvable user', data?.subscription_code)
          break
        }

        check(
          await supabase.from('subscriptions').upsert({
            user_id: userId,
            paystack_customer_code: data.customer?.customer_code,
            paystack_subscription_code: data.subscription_code,
            paystack_email_token: data.email_token,
            status: 'active',
            plan: 'pro',
            current_period_end: data.next_payment_date,
            updated_at: now,
          }, { onConflict: 'user_id' }),
          'subscription.create upsert'
        )
        break
      }

      // Renewal invoices. A paid invoice (including a successful retry after a
      // failure) restores 'active' and moves the paid-through date forward.
      case 'invoice.create':
      case 'invoice.update': {
        if (!data?.paid) break
        const subscriptionCode = data.subscription?.subscription_code
        if (!subscriptionCode) break

        check(
          await supabase.from('subscriptions').update({
            status: 'active',
            plan: 'pro',
            ...(data.subscription?.next_payment_date && {
              current_period_end: data.subscription.next_payment_date,
            }),
            updated_at: now,
          }).eq('paystack_subscription_code', subscriptionCode),
          `${event.event} update`
        )
        break
      }

      // The user cancelled; no further charges. Pro stays on until
      // current_period_end (see is_pro() in the migration).
      case 'subscription.not_renew': {
        check(
          await supabase.from('subscriptions').update({
            status: 'non_renewing',
            updated_at: now,
          }).eq('paystack_subscription_code', data.subscription_code),
          'subscription.not_renew update'
        )
        break
      }

      // Subscription ended. We don't drop the plan here: whether this event
      // arrives at cancel time or at period end, is_pro() keeps access only
      // while current_period_end is in the future.
      case 'subscription.disable': {
        check(
          await supabase.from('subscriptions').update({
            status: 'cancelled',
            updated_at: now,
          }).eq('paystack_subscription_code', data.subscription_code),
          'subscription.disable update'
        )
        break
      }

      case 'invoice.payment_failed': {
        const subscriptionCode = data?.subscription?.subscription_code
        if (!subscriptionCode && !data?.customer?.customer_code) break
        const query = supabase.from('subscriptions').update({ status: 'past_due', updated_at: now })
        check(
          subscriptionCode
            ? await query.eq('paystack_subscription_code', subscriptionCode)
            : await query.eq('paystack_customer_code', data?.customer?.customer_code),
          'invoice.payment_failed update'
        )
        break
      }

      default:
        break
    }

    return NextResponse.json({ received: true })

  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    console.error('[paystack] Webhook processing error:', event?.event, message)
    reportError(error, { event: event?.event })
    // Non-2xx so Paystack retries. Every handler above is safe to re-run.
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 })
  }
}
