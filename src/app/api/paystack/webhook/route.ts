import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'
import { createAdminClient } from '@/lib/supabase-admin'

const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY!

export async function POST(request: NextRequest) {
  const rawBody = await request.text()

  // Verify this request actually came from Paystack, not someone spoofing
  // a "payment succeeded" event. Never skip this check.
  const signature = request.headers.get('x-paystack-signature')
  const expectedSignature = crypto
    .createHmac('sha512', PAYSTACK_SECRET_KEY)
    .update(rawBody)
    .digest('hex')

  if (signature !== expectedSignature) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
  }

  const event = JSON.parse(rawBody)
  const supabase = createAdminClient()

  try {
    switch (event.event) {
      // Fired on the first successful payment for a subscription plan
      case 'charge.success': {
        const data = event.data
        const userId = data.metadata?.user_id

        if (!userId) break // not a subscription charge we initiated, ignore

        await supabase
          .from('subscriptions')
          .upsert({
            user_id: userId,
            paystack_customer_code: data.customer?.customer_code,
            status: 'active',
            plan: 'pro',
            updated_at: new Date().toISOString(),
          }, { onConflict: 'user_id' })

        break
      }

      // Fired when Paystack creates the recurring subscription record
      // (usually alongside charge.success for the first payment)
      case 'subscription.create': {
        const data = event.data
        const userId = data.metadata?.user_id ?? data.customer?.metadata?.user_id

        // subscription.create doesn't always carry your metadata reliably,
        // so fall back to matching on customer_code if we already stored it
        // from charge.success above.
        if (userId) {
          await supabase
            .from('subscriptions')
            .upsert({
              user_id: userId,
              paystack_customer_code: data.customer?.customer_code,
              paystack_subscription_code: data.subscription_code,
              status: 'active',
              plan: 'pro',
              current_period_end: data.next_payment_date,
              updated_at: new Date().toISOString(),
            }, { onConflict: 'user_id' })
        } else if (data.customer?.customer_code) {
          await supabase
            .from('subscriptions')
            .update({
              paystack_subscription_code: data.subscription_code,
              status: 'active',
              current_period_end: data.next_payment_date,
              updated_at: new Date().toISOString(),
            })
            .eq('paystack_customer_code', data.customer.customer_code)
        }

        break
      }

      // Fired when a subscription is cancelled (by user or after failed retries)
      case 'subscription.disable': {
        const data = event.data

        await supabase
          .from('subscriptions')
          .update({
            status: 'cancelled',
            plan: 'free',
            updated_at: new Date().toISOString(),
          })
          .eq('paystack_subscription_code', data.subscription_code)

        break
      }

      // A recurring charge failed — don't cancel immediately, Paystack will
      // retry; just flag it so you could show a "payment issue" banner later.
      case 'invoice.payment_failed': {
        const data = event.data

        await supabase
          .from('subscriptions')
          .update({
            status: 'past_due',
            updated_at: new Date().toISOString(),
          })
          .eq('paystack_customer_code', data.customer?.customer_code)

        break
      }

      default:
        break // ignore events we don't care about
    }

    return NextResponse.json({ received: true })

  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    // Still return 200 territory errors to Paystack are logged for you to review,
    // but returning a 500 here would cause Paystack to keep retrying indefinitely.
    console.error('Webhook processing error:', message)
    return NextResponse.json({ received: true, warning: message })
  }
}
