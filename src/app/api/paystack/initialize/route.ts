import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/server'

const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY!
const PAYSTACK_PLAN_CODE = process.env.PAYSTACK_PLAN_CODE! // PLN_4a3fz59ypdu1v7z

export async function POST(request: NextRequest) {
  const supabase = await createClient()

  try {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user || !user.email) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    // Where Paystack sends the user back after they complete (or cancel) checkout.
    const origin = request.headers.get('origin') || process.env.NEXT_PUBLIC_SITE_URL
    const callback_url = `${origin}/dashboard?upgrade=success`

    const response = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${PAYSTACK_SECRET_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: user.email,
        amount: 9900, // R99 in kobo/cents — Paystack always expects the smallest currency unit
        plan: PAYSTACK_PLAN_CODE,
        callback_url,
        metadata: {
          user_id: user.id, // this is how the webhook will know which Supabase user paid
        },
      }),
    })

    const result = await response.json()

    if (!response.ok || !result.status) {
      return NextResponse.json(
        { error: result.message || 'Failed to initialize payment' },
        { status: 500 }
      )
    }

    // Frontend redirects the user to this URL to complete payment on Paystack's page
    return NextResponse.json({ authorization_url: result.data.authorization_url })

  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
