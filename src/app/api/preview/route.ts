import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'
import { createAdminClient } from '@/lib/supabase-admin'
import { anthropic, MODEL, SYSTEM_PROMPT, previewFormat, cvAndJob, clampScore } from '@/lib/ai'
import { errorResponse, aiErrorResponse } from '@/lib/analysis-server'
import { extractPdfText, TooManyPagesError, MAX_PDF_PAGES } from '@/lib/pdf'
import { MAX_CV_CHARS, MAX_JOB_CHARS } from '@/lib/limits'

export const runtime = 'nodejs'
export const maxDuration = 60

// Anonymous visitors get a short preview: score, verdict, top 3 gaps.
// Limits keep strangers from running up the AI bill.
const PREVIEWS_PER_IP_PER_DAY = 2
const PREVIEWS_PER_DAY = 300
const MAX_FILE_BYTES = 10 * 1024 * 1024

function clientIp(request: NextRequest) {
  // Vercel sets x-real-ip / x-forwarded-for from the connecting client.
  return (
    request.headers.get('x-real-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown'
  )
}

// IPs are hashed before storage, with a server-side secret as salt.
function hashIp(ip: string) {
  const salt = process.env.PREVIEW_IP_SALT || process.env.SUPABASE_SERVICE_ROLE_KEY || ''
  return crypto.createHash('sha256').update(`${salt}:${ip}`).digest('hex')
}

export async function POST(request: NextRequest) {
  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return errorResponse('Invalid request', 400)
  }

  const job = String(form.get('jobDescription') ?? '').trim()
  let cv = String(form.get('cvText') ?? '').trim()
  const file = form.get('file')

  if (!job) return errorResponse('Paste the job description.', 400)
  if (job.length > MAX_JOB_CHARS) return errorResponse('That job description is too long.', 400)

  if (!cv && file instanceof File && file.size > 0) {
    if (file.type !== 'application/pdf') return errorResponse('Upload a PDF, or paste your CV text.', 400)
    if (file.size > MAX_FILE_BYTES) return errorResponse('That PDF is too large (max 10MB).', 400)
    try {
      cv = await extractPdfText(new Uint8Array(await file.arrayBuffer()))
    } catch (error) {
      if (error instanceof TooManyPagesError) {
        return errorResponse(`That PDF has more than ${MAX_PDF_PAGES} pages. Upload just your CV.`, 400)
      }
      return errorResponse('Could not read that PDF. Paste your CV text instead.', 400)
    }
    if (!cv) return errorResponse('No text found in that PDF — it may be a scanned image. Paste your CV text instead.', 422)
  }
  if (!cv) return errorResponse('Paste your CV or upload a PDF.', 400)
  cv = cv.slice(0, MAX_CV_CHARS)

  const admin = createAdminClient()
  const { data: eventId, error: limitError } = await admin.rpc('claim_preview_slot', {
    p_ip_hash: hashIp(clientIp(request)),
    p_per_ip: PREVIEWS_PER_IP_PER_DAY,
    p_per_day: PREVIEWS_PER_DAY,
  })
  if (limitError) return errorResponse('Previews are unavailable right now. Sign up free to analyse your CV.', 503, limitError)
  if (!eventId) {
    return errorResponse(
      "You've used your free previews for today. Sign up free for 3 full analyses a month.",
      429, undefined, { limitReached: true }
    )
  }

  // Failed previews don't count against the visitor.
  const refund = () => admin.from('preview_events').delete().eq('id', eventId)

  try {
    const response = await anthropic.messages.parse({
      model: MODEL,
      max_tokens: 1500,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: `${cvAndJob(cv, job)}\n\nGive a quick first read of how well this CV matches the job.` }],
      output_config: { format: previewFormat },
    })

    const preview = response.parsed_output
    if (response.stop_reason !== 'end_turn' || !preview) {
      await refund()
      return errorResponse('Could not score your CV. Please try again.', 502, response.stop_reason)
    }

    return NextResponse.json({
      preview: {
        job_title: preview.job_title,
        ats_score: clampScore(preview.ats_score),
        verdict: preview.verdict,
        top_missing_keywords: preview.top_missing_keywords.slice(0, 3),
      },
    })
  } catch (error) {
    await refund()
    return aiErrorResponse(error)
  }
}
