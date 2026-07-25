import { NextResponse } from 'next/server'
import { createClient } from '@/lib/server'

const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY!

export async function POST() {
  const supabase = await createClient()

  try {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    const { data: subscription } = await supabase
      .from('subscriptions')
      .select('paystack_subscription_code, paystack_email_token, status')
      .eq('user_id', user.id)
      .single()

    if (!subscription?.paystack_subscription_code || !subscription?.paystack_email_token) {
      return NextResponse.json(
        { error: 'No active subscription found to cancel.' },
        { status: 404 }
      )
    }

    if (subscription.status !== 'active') {
      return NextResponse.json(
        { error: 'Subscription is not currently active.' },
        { status: 400 }
      )
    }

    const response = await fetch('https://api.paystack.co/subscription/disable', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${PAYSTACK_SECRET_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        code: subscription.paystack_subscription_code,
        token: subscription.paystack_email_token,
      }),
    })

    const result = await response.json()

    if (!response.ok || !result.status) {
      return NextResponse.json(
        { error: result.message || 'Failed to cancel subscription' },
        { status: 500 }
      )
    }

    // Paystack will also send a subscription.disable webhook event shortly
    // after this, which is what actually flips the DB row to 'cancelled'.
    // We don't update it here directly — the webhook stays the single
    // source of truth, so the DB never drifts from what Paystack thinks is true.

    return NextResponse.json({ success: true })

  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
