import { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase-admin'
import { anthropic, MODEL, SYSTEM_PROMPT, coverLetterFormat, cvAndJob } from '@/lib/ai'
import { loadOwnedAnalysis, errorResponse, aiErrorResponse } from '@/lib/analysis-server'
import {
  COVER_LETTER_LENGTHS, COVER_LETTER_TONES, REGENERATION_LIMITS,
  type CoverLetterLength, type CoverLetterTone,
} from '@/lib/analysis'

export const maxDuration = 120

const TONE_GUIDE: Record<CoverLetterTone, string> = {
  formal: 'Formal and professional.',
  warm: 'Warm, personable and enthusiastic, while staying professional.',
  concise: 'Direct and to the point, with no filler.',
}
const LENGTH_GUIDE: Record<CoverLetterLength, string> = {
  short: 'About 150 words.',
  standard: 'About 250-300 words.',
  long: 'About 400 words.',
}

export async function POST(request: NextRequest) {
  let body: { analysisId?: unknown; tone?: unknown; length?: unknown }
  try {
    body = await request.json()
  } catch {
    return errorResponse('Invalid request', 400)
  }

  const tone = body.tone as CoverLetterTone
  const length = body.length as CoverLetterLength
  if (!COVER_LETTER_TONES.includes(tone) || !COVER_LETTER_LENGTHS.includes(length)) {
    return errorResponse('Choose a tone and length.', 400)
  }

  const loaded = await loadOwnedAnalysis(body.analysisId)
  if (loaded.error) return loaded.error
  const { analysis, cvText, isPro } = loaded

  const limit = isPro ? REGENERATION_LIMITS.pro : REGENERATION_LIMITS.free
  const used = analysis.cover_letter_regenerations
  if (used >= limit) {
    return errorResponse(
      isPro
        ? `You've rewritten this cover letter ${limit} times. Run a new analysis for a fresh start.`
        : `Free accounts can rewrite each cover letter ${limit} times. Upgrade to Pro for more.`,
      402, undefined, { limitReached: !isPro }
    )
  }

  // Reserve the rewrite first. The `eq` on the current count makes this a
  // compare-and-swap, so two parallel requests can't both use the last one.
  const admin = createAdminClient()
  const { data: reserved, error: reserveError } = await admin
    .from('analyses')
    .update({ cover_letter_regenerations: used + 1, updated_at: new Date().toISOString() })
    .eq('id', analysis.id)
    .eq('cover_letter_regenerations', used)
    .select('id')
  if (reserveError) return errorResponse('Could not rewrite the cover letter. Please try again.', 500, reserveError)
  if (!reserved?.length) return errorResponse('Another rewrite is in progress. Please try again.', 409)

  const release = () =>
    admin.from('analyses').update({ cover_letter_regenerations: used }).eq('id', analysis.id)

  try {
    const response = await anthropic.messages.parse({
      model: MODEL,
      max_tokens: 8000,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: 'user',
          content:
            `${cvAndJob(cvText, analysis.job_description)}\n\n` +
            (analysis.cover_letter ? `<current_cover_letter>\n${analysis.cover_letter}\n</current_cover_letter>\n\n` : '') +
            `Write a new cover letter for this job. Tone: ${TONE_GUIDE[tone]} Length: ${LENGTH_GUIDE[length]}`,
        },
      ],
      output_config: { format: coverLetterFormat },
    })

    const letter = response.parsed_output?.cover_letter?.trim()
    if (response.stop_reason !== 'end_turn' || !letter) {
      await release()
      return errorResponse('Could not rewrite the cover letter. Please try again.', 502, response.stop_reason)
    }

    const { error: saveError } = await admin
      .from('analyses')
      .update({ cover_letter: letter, updated_at: new Date().toISOString() })
      .eq('id', analysis.id)
    if (saveError) {
      await release()
      return errorResponse('Could not save the new cover letter. Please try again.', 500, saveError)
    }

    return NextResponse.json({ coverLetter: letter, remaining: limit - used - 1 })
  } catch (error) {
    await release()
    return aiErrorResponse(error)
  }
}
