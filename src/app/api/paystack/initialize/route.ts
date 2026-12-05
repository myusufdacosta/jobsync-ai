import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/server'

const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY!
const PAYSTACK_PLAN_CODE = process.env.PAYSTACK_PLAN_CODE!

export async function POST(request: NextRequest) {
  const supabase = await createClient()

  try {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user || !user.email) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    // Don't start a second subscription for someone who already has Pro.
    const { data: usage, error: usageError } = await supabase.rpc('get_usage')
    if (usageError) {
      console.error('[paystack/initialize] get_usage failed:', usageError.message)
      return NextResponse.json({ error: 'Could not start checkout. Please try again.' }, { status: 500 })
    }
    if (usage?.is_pro) {
      return NextResponse.json({ error: "You're already on Pro." }, { status: 409 })
    }

    // Where Paystack sends the user back after checkout. Prefer the configured
    // site URL over the request's Origin header.
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin
    const callback_url = `${siteUrl.replace(/\/$/, '')}/dashboard?upgrade=success`

    const response = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${PAYSTACK_SECRET_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: user.email,
        amount: 9900, // R99 in cents. The plan's own amount takes precedence on Paystack's side.
        plan: PAYSTACK_PLAN_CODE,
        callback_url,
        metadata: {
          user_id: user.id, // how the webhook knows which Supabase user paid
        },
      }),
    })

    const result = await response.json()

    if (!response.ok || !result.status) {
      console.error('[paystack/initialize] Paystack error:', result.message)
      return NextResponse.json({ error: 'Could not start checkout. Please try again.' }, { status: 502 })
    }

    return NextResponse.json({ authorization_url: result.data.authorization_url })

  } catch (error: unknown) {
    console.error('[paystack/initialize] Error:', error)
    return NextResponse.json({ error: 'Could not start checkout. Please try again.' }, { status: 500 })
  }
}
