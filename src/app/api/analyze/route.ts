import { NextRequest, NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { parsePartialJson } from '@/lib/partial-json'
import { createClient } from '@/lib/server'
import { claimAnalysisSlot, refundAnalysisSlot } from '@/lib/check-limit'
import { MAX_CV_CHARS, MAX_JOB_CHARS } from '@/lib/limits'
import { anthropic, MODEL, SYSTEM_PROMPT, analysisFormat, cvAndJob, clampScore } from '@/lib/ai'
import type { StoredResult } from '@/lib/analysis'

// Streaming keeps the connection busy, but the whole run (generation + save)
// must still finish inside the function's time limit.
export const maxDuration = 300

// How often to send a partial result to the browser while the model writes.
const PARTIAL_INTERVAL_MS = 150

function fail(message: string, status: number, detail?: unknown) {
  // Details go to the server log, never to the client.
  if (detail !== undefined) console.error('[analyze]', message, detail)
  return NextResponse.json({ error: message }, { status })
}

function friendlyError(error: unknown): string {
  if (error instanceof Anthropic.RateLimitError) return 'The AI service is busy right now. Please try again in a minute.'
  if (error instanceof Anthropic.APIError) return 'The AI service returned an error. Please try again.'
  return 'Something went wrong. Please try again.'
}

/**
 * Responds with newline-delimited JSON events:
 *   {"type":"partial","data":{...}}   the analysis so far, repeatedly
 *   {"type":"done","analysisId":"..."} saved; the browser can show /results
 *   {"type":"error","error":"..."}     failed; the usage slot was refunded
 * Errors before generation starts (auth, validation, quota) are plain JSON
 * responses with an HTTP error status.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return fail('Not authenticated', 401)

  let body: { cvId?: unknown; jobDescription?: unknown }
  try {
    body = await request.json()
  } catch {
    return fail('Invalid request', 400)
  }
  const { cvId, jobDescription } = body

  if (!cvId || typeof cvId !== 'string') return fail('Missing or invalid cvId', 400)
  if (!jobDescription || typeof jobDescription !== 'string' || !jobDescription.trim()) {
    return fail('Missing job description', 400)
  }
  if (jobDescription.length > MAX_JOB_CHARS) {
    return fail(`Job description is too long (max ${MAX_JOB_CHARS.toLocaleString()} characters).`, 400)
  }

  // Ownership check: only the user's own CVs can be analysed.
  const { data: cvData, error: cvError } = await supabase
    .from('cvs')
    .select('extracted_text')
    .eq('id', cvId)
    .eq('user_id', user.id)
    .maybeSingle()

  if (cvError) return fail('Could not load your CV. Please try again.', 500, cvError)
  if (!cvData) return fail('CV not found.', 404)

  const cvText: string = cvData.extracted_text || ''
  if (!cvText.trim()) return fail('No CV text found. Please re-upload your CV.', 400)

  // Claim a slot only once the request is known to be valid. The check and
  // the usage record are one atomic step, so parallel requests can't all
  // pass a free-tier check that happens before the slow AI call.
  let usageId: string | null
  try {
    const claim = await claimAnalysisSlot(supabase)
    if (!claim.allowed) {
      return NextResponse.json(
        {
          error: `You've used all ${claim.limit} free analyses this month. Upgrade to Pro for unlimited analyses.`,
          limitReached: true,
        },
        { status: 402 }
      )
    }
    usageId = claim.usageId
  } catch (error) {
    return fail('Could not check your usage. Please try again.', 500, error)
  }

  const encoder = new TextEncoder()

  const body$ = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true
      const send = (event: object) => {
        if (!open) return
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + '\n'))
        } catch {
          // The browser went away. Keep going so the analysis is still saved
          // and shows up in the user's history.
          open = false
        }
      }

      const failStream = async (message: string, detail?: unknown) => {
        if (detail !== undefined) console.error('[analyze]', message, detail)
        await refundAnalysisSlot(usageId)
        send({ type: 'error', error: message })
      }

      try {
        const stream = anthropic.messages.stream({
          model: MODEL,
          max_tokens: 16000,
          system: SYSTEM_PROMPT,
          messages: [
            {
              role: 'user',
              content: `${cvAndJob(cvText.slice(0, MAX_CV_CHARS), jobDescription)}\n\nAnalyse how well this CV matches the job description.`,
            },
          ],
          output_config: { format: analysisFormat },
        })

        let lastSent = 0
        stream.on('text', (_delta, snapshot) => {
          const now = Date.now()
          if (now - lastSent < PARTIAL_INTERVAL_MS) return
          const data = parsePartialJson(snapshot)
          if (data && typeof data === 'object') {
            lastSent = now
            send({ type: 'partial', data })
          }
        })

        const message = await stream.finalMessage()

        if (message.stop_reason === 'refusal') {
          return await failStream(
            'The AI could not analyse this CV and job description. Please check the text and try again.',
            message.stop_details
          )
        }
        const analysis = message.parsed_output
        if (message.stop_reason === 'max_tokens' || !analysis) {
          return await failStream('The analysis was incomplete. Please try again.', message.stop_reason)
        }

        const atsScore = clampScore(analysis.ats_score)
        const result: StoredResult = {
          verdict: analysis.verdict,
          score_breakdown: analysis.score_breakdown.map((b) => ({ ...b, score: clampScore(b.score) })),
          strengths: analysis.strengths,
          missing_keywords: analysis.missing_keywords,
          bullet_rewrites: analysis.bullet_rewrites,
          other_improvements: analysis.other_improvements,
        }

        // Send the complete, cleaned result so the screen matches what's saved.
        send({ type: 'partial', data: { ...analysis, ...result, ats_score: atsScore } })

        const { data: saved, error: saveError } = await supabase
          .from('analyses')
          .insert({
            user_id: user.id,
            cv_id: cvId,
            job_description: jobDescription,
            job_title: analysis.job_title,
            company: analysis.company,
            ats_score: atsScore,
            missing_keywords: analysis.missing_keywords.map((k) => k.keyword),
            // Kept for older code paths; the structured result is in `result`.
            optimized_cv: analysis.other_improvements.join('\n\n'),
            cover_letter: analysis.cover_letter,
            result,
          })
          .select('id')
          .single()

        if (saveError || !saved) {
          return await failStream('Could not save your analysis. Please try again.', saveError)
        }

        send({ type: 'done', analysisId: saved.id })
      } catch (error) {
        await failStream(friendlyError(error), error instanceof Error ? error.message : error)
      } finally {
        if (open) {
          try { controller.close() } catch { /* already closed */ }
        }
      }
    },
  })

  return new Response(body$, {
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    },
  })
}
