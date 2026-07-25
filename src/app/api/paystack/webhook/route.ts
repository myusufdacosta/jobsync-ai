import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'
import { createAdminClient } from '@/lib/supabase-admin'

const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY!

export async function POST(request: NextRequest) {
  const rawBody = await request.text()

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
      case 'charge.success': {
        const data = event.data
        const userId = data.metadata?.user_id

        if (!userId) break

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

      // Fired when Paystack creates the recurring subscription record.
      // Also carries the email_token, which is required later to cancel
      // the subscription via the API — save it now, there's no other
      // easy way to retrieve it after the fact.
      case 'subscription.create': {
        const data = event.data
        const userId = data.metadata?.user_id ?? data.customer?.metadata?.user_id

        if (userId) {
          await supabase
            .from('subscriptions')
            .upsert({
              user_id: userId,
              paystack_customer_code: data.customer?.customer_code,
              paystack_subscription_code: data.subscription_code,
              paystack_email_token: data.email_token,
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
              paystack_email_token: data.email_token,
              status: 'active',
              current_period_end: data.next_payment_date,
              updated_at: new Date().toISOString(),
            })
            .eq('paystack_customer_code', data.customer.customer_code)
        }

        break
      }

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
        break
    }

    return NextResponse.json({ received: true })

  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    console.error('Webhook processing error:', message)
    return NextResponse.json({ received: true, warning: message })
  }
}
