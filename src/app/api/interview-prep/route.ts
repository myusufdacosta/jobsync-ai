import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase-admin'
import { anthropic, MODEL, SYSTEM_PROMPT, interviewPrepFormat, cvAndJob } from '@/lib/ai'
import { loadOwnedAnalysis, errorResponse, aiErrorResponse } from '@/lib/analysis-server'

export const maxDuration = 120

// Pro feature: likely interview questions with suggested answers, generated
// once per analysis and saved.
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
    return errorResponse('Interview prep is a Pro feature. Upgrade to Pro to unlock it.', 402, undefined, { limitReached: true })
  }
  if (analysis.interview_prep) {
    return NextResponse.json({ interviewPrep: analysis.interview_prep })
  }

  try {
    const response = await anthropic.messages.parse({
      model: MODEL,
      max_tokens: 12000,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: 'user',
          content:
            `${cvAndJob(cvText, analysis.job_description)}\n\n` +
            'Prepare this candidate for an interview for this job: the questions they are most likely to be asked ' +
            '(mix technical, behavioural and motivation questions, and probe the gaps between the CV and the job), ' +
            'with a strong suggested answer for each.',
        },
      ],
      output_config: { format: interviewPrepFormat },
    })

    const prep = response.parsed_output
    if (response.stop_reason !== 'end_turn' || !prep?.questions?.length) {
      return errorResponse('Could not prepare interview questions. Please try again.', 502, response.stop_reason)
    }

    const { error: saveError } = await createAdminClient()
      .from('analyses')
      .update({ interview_prep: prep, updated_at: new Date().toISOString() })
      .eq('id', analysis.id)
    if (saveError) console.error('[interview-prep] save failed', saveError.message)

    return NextResponse.json({ interviewPrep: prep })
  } catch (error) {
    return aiErrorResponse(error)
  }
}
