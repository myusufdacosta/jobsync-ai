import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { createFakeSupabase, type Call } from '@/test/fake-supabase'
import { parse } from '@/test/fake-anthropic'

let userDb = createFakeSupabase()
let adminDb = createFakeSupabase()
vi.mock('@/lib/server', () => ({ createClient: async () => userDb.client }))
vi.mock('@/lib/supabase-admin', () => ({ createAdminClient: () => adminDb.client }))
vi.mock('@anthropic-ai/sdk', () => import('@/test/fake-anthropic'))

const { POST } = await import('./route')

const request = (body: unknown) =>
  new NextRequest('http://localhost/api/tailored-cv', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
  })

const CV = {
  name: 'Thandi M',
  contact_line: 'thandi@example.com',
  summary: 'Analyst.',
  sections: [{ title: 'Experience', entries: [{ heading: 'Analyst', subheading: 'Shop · 2022', bullets: ['Built SQL reports'] }] }],
  changes: ['Led with SQL'],
}

function setup({ isPro = true, existing = null as unknown } = {}) {
  userDb = createFakeSupabase((call: Call) => {
    if (call.table === 'analyses') {
      return {
        data: {
          id: 'a-1', cv_id: 'cv-1', job_description: 'JD', tailored_cv: existing,
          result: { missing_keywords: [{ keyword: 'Power BI', where_to_add: 'skills' }], bullet_rewrites: [], other_improvements: [] },
        },
      }
    }
    if (call.table === 'cvs') return { data: { extracted_text: 'CV text' } }
  })
  userDb.setUser({ id: 'user-1' })
  userDb.onRpc(() => ({ data: { is_pro: isPro } }))
  adminDb = createFakeSupabase()
  parse.mockReset()
}

describe('POST /api/tailored-cv', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('is Pro only', async () => {
    setup({ isPro: false })
    const res = await POST(request({ analysisId: 'a-1' }))
    expect(res.status).toBe(402)
    expect(parse).not.toHaveBeenCalled()
  })

  it('returns a saved CV without calling the AI again', async () => {
    setup({ existing: CV })
    const res = await POST(request({ analysisId: 'a-1' }))
    expect(await res.json()).toEqual({ tailoredCv: CV })
    expect(parse).not.toHaveBeenCalled()
  })

  it('writes the CV from the earlier advice and saves it', async () => {
    setup()
    parse.mockResolvedValue({ stop_reason: 'end_turn', parsed_output: CV })
    const res = await POST(request({ analysisId: 'a-1' }))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ tailoredCv: CV })
    expect(parse.mock.calls[0][0].messages[0].content).toContain('Power BI')
    expect(adminDb.calls).toContainEqual(expect.objectContaining({
      table: 'analyses', op: 'update', values: expect.objectContaining({ tailored_cv: CV }), filters: { id: 'a-1' },
    }))
  })

  it('does not save an incomplete CV', async () => {
    setup()
    parse.mockResolvedValue({ stop_reason: 'max_tokens', parsed_output: null })
    expect((await POST(request({ analysisId: 'a-1' }))).status).toBe(502)
    expect(adminDb.calls).toHaveLength(0)
  })
})
