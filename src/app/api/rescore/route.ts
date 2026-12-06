import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase-admin'
import { anthropic, MODEL, SYSTEM_PROMPT, rescoreFormat, cvAndJob, clampScore } from '@/lib/ai'
import { loadOwnedAnalysis, errorResponse, aiErrorResponse } from '@/lib/analysis-server'
import { MAX_CV_CHARS } from '@/lib/limits'
import { RESCORE_LIMITS } from '@/lib/analysis'

export const maxDuration = 120

// Scores an edited CV against the same job, so users can see their changes
// work. Limited per analysis; doesn't use the monthly analysis quota.
export async function POST(request: NextRequest) {
  let body: { analysisId?: unknown; cvText?: unknown }
  try {
    body = await request.json()
  } catch {
    return errorResponse('Invalid request', 400)
  }

  const cvText = typeof body.cvText === 'string' ? body.cvText.trim() : ''
  if (!cvText) return errorResponse('Paste or upload your updated CV first.', 400)
  if (cvText.length > MAX_CV_CHARS) {
    return errorResponse(`Your CV is too long (max ${MAX_CV_CHARS.toLocaleString()} characters).`, 400)
  }

  const loaded = await loadOwnedAnalysis(body.analysisId)
  if (loaded.error) return loaded.error
  const { analysis, cvText: previousCv, isPro } = loaded

  const limit = isPro ? RESCORE_LIMITS.pro : RESCORE_LIMITS.free
  const used = analysis.rescore_count ?? 0
  if (used >= limit) {
    return errorResponse(
      isPro
        ? `You've re-scored this job ${limit} times. Run a new analysis for a fresh start.`
        : `Free accounts can re-score each job ${limit} times. Upgrade for more.`,
      402, undefined, { limitReached: !isPro }
    )
  }

  // Reserve one re-score (compare-and-swap on the count, like cover letters).
  const admin = createAdminClient()
  const { data: reserved, error: reserveError } = await admin
    .from('analyses')
    .update({ rescore_count: used + 1 })
    .eq('id', analysis.id)
    .eq('rescore_count', used)
    .select('id')
  if (reserveError) return errorResponse('Could not re-score your CV. Please try again.', 500, reserveError)
  if (!reserved?.length) return errorResponse('Another re-score is in progress. Please try again.', 409)

  const release = () =>
    admin.from('analyses').update({ rescore_count: used }).eq('id', analysis.id).eq('rescore_count', used + 1)

  try {
    const response = await anthropic.messages.parse({
      model: MODEL,
      max_tokens: 4000,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: 'user',
          content:
            `<previous_cv>\n${previousCv}\n</previous_cv>\n\n` +
            `${cvAndJob(cvText, analysis.job_description)}\n\n` +
            `The previous CV scored ${analysis.ats_score}/100 for this job. Score the updated CV (in <cv>) the same way, ` +
            'judging only what it says.',
        },
      ],
      output_config: { format: rescoreFormat },
    })

    const result = response.parsed_output
    if (response.stop_reason !== 'end_turn' || !result) {
      await release()
      return errorResponse('Could not re-score your CV. Please try again.', 502, response.stop_reason)
    }

    const { data: saved, error: saveError } = await admin
      .from('rescores')
      .insert({
        analysis_id: analysis.id,
        user_id: loaded.userId,
        cv_text: cvText,
        ats_score: clampScore(result.ats_score),
        score_breakdown: result.score_breakdown.map((b) => ({ ...b, score: clampScore(b.score) })),
        missing_keywords: result.missing_keywords,
        summary: result.summary,
      })
      .select('id, created_at, ats_score, score_breakdown, missing_keywords, summary')
      .single()
    if (saveError || !saved) {
      await release()
      return errorResponse('Could not save your re-score. Please try again.', 500, saveError)
    }

    return NextResponse.json({ rescore: saved, remaining: limit - used - 1 })
  } catch (error) {
    await release()
    return aiErrorResponse(error)
  }
}
