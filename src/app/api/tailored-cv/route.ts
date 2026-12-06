import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase-admin'
import { anthropic, MODEL, SYSTEM_PROMPT, tailoredCvFormat, cvAndJob } from '@/lib/ai'
import { loadOwnedAnalysis, errorResponse, aiErrorResponse } from '@/lib/analysis-server'

export const maxDuration = 300

// Pro feature: the whole CV rewritten for this job, ready to download.
// Generated once per analysis and saved.
export async function POST(request: NextRequest) {
  let body: { analysisId?: unknown }
  try {
    body = await request.json()
  } catch {
    return errorResponse('Invalid request', 400)
  }

  const loaded = await loadOwnedAnalysis(body.analysisId)
  if (loaded.error) return loaded.error
  const { analysis, cvText, isPro } = loaded

  if (!isPro) {
    return errorResponse('The tailored CV is a Pro feature. Upgrade to unlock it.', 402, undefined, { limitReached: true })
  }
  if (analysis.tailored_cv) {
    return NextResponse.json({ tailoredCv: analysis.tailored_cv })
  }

  // Reuse the analysis so the CV follows the advice the user already saw.
  const advice = analysis.result
    ? JSON.stringify({
        missing_keywords: analysis.result.missing_keywords,
        bullet_rewrites: analysis.result.bullet_rewrites,
        other_improvements: analysis.result.other_improvements,
      })
    : ''

  try {
    const response = await anthropic.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: 'user',
          content:
            `${cvAndJob(cvText, analysis.job_description)}\n\n` +
            (advice ? `<earlier_advice>\n${advice}\n</earlier_advice>\n\n` : '') +
            'Rewrite this whole CV for this job, applying the earlier advice where it is honest to do so. ' +
            'Keep every real employer, role, date and qualification. Reorder and reword to lead with what this job ' +
            'needs, and work in missing keywords only where the CV supports them. Do not add experience, tools, ' +
            'numbers or qualifications the CV does not mention.',
        },
      ],
      output_config: { format: tailoredCvFormat },
    })

    const tailoredCv = response.parsed_output
    if (response.stop_reason !== 'end_turn' || !tailoredCv?.sections?.length) {
      return errorResponse('Could not write your tailored CV. Please try again.', 502, response.stop_reason)
    }

    const { error: saveError } = await createAdminClient()
      .from('analyses')
      .update({ tailored_cv: tailoredCv, updated_at: new Date().toISOString() })
      .eq('id', analysis.id)
    if (saveError) console.error('[tailored-cv] save failed', saveError.message)

    return NextResponse.json({ tailoredCv })
  } catch (error) {
    return aiErrorResponse(error)
  }
}
