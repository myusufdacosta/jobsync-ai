import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/server'
import { JOB_PASS, JOB_PASS_PRODUCT, PRO_MONTHLY } from '@/lib/pricing'
import { reportError } from '@/lib/monitoring'

const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY!
const PAYSTACK_PLAN_CODE = process.env.PAYSTACK_PLAN_CODE!

// Starts a Paystack checkout for either the monthly Pro subscription
// (default) or the once-off 30-day job hunt pass.
export async function POST(request: NextRequest) {
  const supabase = await createClient()

  try {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user || !user.email) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    const body = await request.json().catch(() => ({}))
    const product = body?.product === 'pass' ? 'pass' : 'pro'

    const { data: usage, error: usageError } = await supabase.rpc('get_usage')
    if (usageError) {
      console.error('[paystack/initialize] get_usage failed:', usageError.message)
      return NextResponse.json({ error: 'Could not start checkout. Please try again.' }, { status: 500 })
    }
    // A subscriber already has everything; a pass holder may extend the pass
    // or move to the monthly plan.
    if (usage?.subscribed) {
      return NextResponse.json({ error: "You're already on Pro." }, { status: 409 })
    }

    // Where Paystack sends the user back after checkout. Prefer the configured
    // site URL over the request's Origin header.
    const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin).replace(/\/$/, '')
    const callback_url = `${siteUrl}/dashboard?upgrade=success&product=${product}`

    const payload = product === 'pass'
      ? {
          email: user.email,
          amount: JOB_PASS.cents,
          currency: 'ZAR',
          callback_url,
          metadata: { user_id: user.id, product: JOB_PASS_PRODUCT },
        }
      : {
          email: user.email,
          amount: PRO_MONTHLY.cents, // the plan's own amount takes precedence on Paystack's side
          plan: PAYSTACK_PLAN_CODE,
          callback_url,
          metadata: { user_id: user.id }, // how the webhook knows which Supabase user paid
        }

    const response = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${PAYSTACK_SECRET_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })

    const result = await response.json()

    if (!response.ok || !result.status) {
      console.error('[paystack/initialize] Paystack error:', result.message)
      reportError(new Error(`Paystack initialize failed: ${result.message}`), { product })
      return NextResponse.json({ error: 'Could not start checkout. Please try again.' }, { status: 502 })
    }

    return NextResponse.json({ authorization_url: result.data.authorization_url })

  } catch (error: unknown) {
    console.error('[paystack/initialize] Error:', error)
    reportError(error, { route: 'paystack/initialize' })
    return NextResponse.json({ error: 'Could not start checkout. Please try again.' }, { status: 500 })
  }
}
