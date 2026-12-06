import { describe, it, expect, vi, beforeEach } from 'vitest'
import crypto from 'node:crypto'
import { NextRequest } from 'next/server'
import { createFakeSupabase, type Call } from '@/test/fake-supabase'

let fake = createFakeSupabase()
vi.mock('@/lib/supabase-admin', () => ({ createAdminClient: () => fake.client }))

const { POST } = await import('./route')

const SECRET = 'sk_test_webhook_secret'

function signedRequest(body: unknown, signature?: string) {
  const raw = JSON.stringify(body)
  const sig = signature ?? crypto.createHmac('sha512', SECRET).update(raw).digest('hex')
  return new NextRequest('http://localhost/api/paystack/webhook', {
    method: 'POST',
    body: raw,
    headers: { 'x-paystack-signature': sig },
  })
}

const writes = () => fake.calls.filter((c) => c.op !== 'select')

describe('Paystack webhook', () => {
  beforeEach(() => {
    fake = createFakeSupabase()
  })

  it('rejects a bad signature without touching the database', async () => {
    const res = await POST(signedRequest({ event: 'charge.success', data: {} }, 'deadbeef'))
    expect(res.status).toBe(401)
    expect(fake.calls).toHaveLength(0)
  })

  it('rejects a missing signature', async () => {
    const req = new NextRequest('http://localhost/api/paystack/webhook', { method: 'POST', body: '{}' })
    expect((await POST(req)).status).toBe(401)
  })

  it('activates Pro on first charge using metadata.user_id', async () => {
    const res = await POST(signedRequest({
      event: 'charge.success',
      data: { metadata: { user_id: 'user-1' }, customer: { customer_code: 'CUS_1' } },
    }))
    expect(res.status).toBe(200)
    expect(writes()).toEqual([
      expect.objectContaining({
        table: 'subscriptions',
        op: 'upsert',
        values: expect.objectContaining({ user_id: 'user-1', status: 'active', plan: 'pro', paystack_customer_code: 'CUS_1' }),
        options: { onConflict: 'user_id' },
      }),
    ])
  })

  it('resolves the user by customer code when a renewal has no metadata', async () => {
    fake = createFakeSupabase((call: Call) =>
      call.op === 'select' && call.filters.paystack_customer_code === 'CUS_9'
        ? { data: { user_id: 'user-9' } }
        : undefined
    )
    const res = await POST(signedRequest({ event: 'charge.success', data: { customer: { customer_code: 'CUS_9' } } }))
    expect(res.status).toBe(200)
    expect(writes()[0]).toMatchObject({ op: 'upsert', values: { user_id: 'user-9', status: 'active' } })
  })

  it('acknowledges a charge it cannot attribute without writing', async () => {
    const res = await POST(signedRequest({ event: 'charge.success', data: { customer: { customer_code: 'CUS_unknown' } } }))
    expect(res.status).toBe(200)
    expect(writes()).toHaveLength(0)
  })

  it('stores subscription and email token on subscription.create', async () => {
    await POST(signedRequest({
      event: 'subscription.create',
      data: {
        customer: { customer_code: 'CUS_1', metadata: { user_id: 'user-1' } },
        subscription_code: 'SUB_1',
        email_token: 'tok_1',
        next_payment_date: '2027-01-06T00:00:00.000Z',
      },
    }))
    expect(writes()[0]).toMatchObject({
      op: 'upsert',
      values: {
        user_id: 'user-1',
        paystack_subscription_code: 'SUB_1',
        paystack_email_token: 'tok_1',
        current_period_end: '2027-01-06T00:00:00.000Z',
      },
    })
  })

  it('marks non_renewing on subscription.not_renew without dropping the plan', async () => {
    await POST(signedRequest({ event: 'subscription.not_renew', data: { subscription_code: 'SUB_1' } }))
    const [w] = writes()
    expect(w).toMatchObject({ op: 'update', values: { status: 'non_renewing' }, filters: { paystack_subscription_code: 'SUB_1' } })
    expect(w.values).not.toHaveProperty('plan')
  })

  it('marks cancelled on subscription.disable without dropping the plan', async () => {
    await POST(signedRequest({ event: 'subscription.disable', data: { subscription_code: 'SUB_1' } }))
    const [w] = writes()
    expect(w).toMatchObject({ op: 'update', values: { status: 'cancelled' } })
    expect(w.values).not.toHaveProperty('plan')
  })

  it('restores active and extends the period on a paid invoice', async () => {
    await POST(signedRequest({
      event: 'invoice.update',
      data: { paid: true, subscription: { subscription_code: 'SUB_1', next_payment_date: '2027-02-06' } },
    }))
    expect(writes()[0]).toMatchObject({
      op: 'update',
      values: { status: 'active', current_period_end: '2027-02-06' },
      filters: { paystack_subscription_code: 'SUB_1' },
    })
  })

  it('ignores an unpaid invoice', async () => {
    await POST(signedRequest({ event: 'invoice.update', data: { paid: false, subscription: { subscription_code: 'SUB_1' } } }))
    expect(writes()).toHaveLength(0)
  })

  it('marks past_due on a failed payment', async () => {
    await POST(signedRequest({ event: 'invoice.payment_failed', data: { subscription: { subscription_code: 'SUB_1' } } }))
    expect(writes()[0]).toMatchObject({ op: 'update', values: { status: 'past_due' }, filters: { paystack_subscription_code: 'SUB_1' } })
  })

  it('returns 500 when a database write fails, so Paystack retries', async () => {
    fake = createFakeSupabase((call) => (call.op === 'upsert' ? { error: { message: 'boom' } } : undefined))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await POST(signedRequest({ event: 'charge.success', data: { metadata: { user_id: 'user-1' } } }))
    expect(res.status).toBe(500)
  })

  it('ignores events it does not handle', async () => {
    const res = await POST(signedRequest({ event: 'transfer.success', data: {} }))
    expect(res.status).toBe(200)
    expect(writes()).toHaveLength(0)
  })

  describe('job hunt pass', () => {
    const passCharge = (data: object) => signedRequest({
      event: 'charge.success',
      data: { reference: 'ref-1', amount: 4900, currency: 'ZAR', metadata: { user_id: 'user-1', product: 'job_pass' }, customer: { customer_code: 'CUS_1' }, ...data },
    })

    it('records the pass and leaves the subscription alone', async () => {
      const res = await POST(passCharge({}))
      expect(res.status).toBe(200)
      expect(fake.rpcArgs).toEqual([{
        name: 'record_job_pass',
        args: { p_user_id: 'user-1', p_reference: 'ref-1', p_amount: 4900, p_days: 30 },
      }])
      expect(writes()).toHaveLength(0)
    })

    it('reads metadata sent as a JSON string', async () => {
      await POST(passCharge({ metadata: JSON.stringify({ user_id: 'user-2', product: 'job_pass' }) }))
      expect(fake.rpcArgs[0].args).toMatchObject({ p_user_id: 'user-2' })
    })

    it('ignores a pass charge for less than the price', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {})
      const res = await POST(passCharge({ amount: 100 }))
      expect(res.status).toBe(200)
      expect(fake.rpcArgs).toHaveLength(0)
      expect(writes()).toHaveLength(0)
    })

    it('returns 500 so Paystack retries when recording fails', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      fake.onRpc(() => ({ error: { message: 'db down' } }))
      expect((await POST(passCharge({}))).status).toBe(500)
    })
  })
})
