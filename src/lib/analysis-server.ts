import { NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { createClient } from '@/lib/server'
import { MAX_CV_CHARS } from '@/lib/limits'

// Loads an analysis the signed-in user owns, its CV text, and their Pro
// status. Returns either the data or a ready-made error response.
export type OwnedAnalysis = {
  analysis: {
    id: string
    cv_id: string
    job_description: string
    cover_letter: string | null
    cover_letter_regenerations: number
    interview_prep: unknown
  }
  cvText: string
  isPro: boolean
}

export async function loadOwnedAnalysis(
  analysisId: unknown
): Promise<{ error: NextResponse } | ({ error?: never } & OwnedAnalysis)> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: errorResponse('Not authenticated', 401) }

  if (!analysisId || typeof analysisId !== 'string') {
    return { error: errorResponse('Missing or invalid analysisId', 400) }
  }

  const { data: analysis, error } = await supabase
    .from('analyses')
    .select('id, cv_id, job_description, cover_letter, cover_letter_regenerations, interview_prep')
    .eq('id', analysisId)
    .eq('user_id', user.id)
    .maybeSingle()
  if (error) return { error: errorResponse('Could not load this analysis.', 500, error) }
  if (!analysis) return { error: errorResponse('Analysis not found.', 404) }

  const { data: cv } = await supabase
    .from('cvs')
    .select('extracted_text')
    .eq('id', analysis.cv_id)
    .eq('user_id', user.id)
    .maybeSingle()
  if (!cv?.extracted_text) {
    return { error: errorResponse('The CV for this analysis was not found. Please run a new analysis.', 404) }
  }

  const { data: usage } = await supabase.rpc('get_usage')

  return {
    analysis: analysis as OwnedAnalysis['analysis'],
    cvText: (cv.extracted_text as string).slice(0, MAX_CV_CHARS),
    isPro: Boolean(usage?.is_pro),
  }
}

export function errorResponse(message: string, status: number, detail?: unknown, extra?: object) {
  if (detail !== undefined) console.error('[api]', message, detail)
  return NextResponse.json({ error: message, ...extra }, { status })
}

export function aiErrorResponse(error: unknown) {
  if (error instanceof Anthropic.RateLimitError) {
    return errorResponse('The AI service is busy right now. Please try again in a minute.', 503, error.message)
  }
  if (error instanceof Anthropic.APIError) {
    return errorResponse('The AI service returned an error. Please try again.', 502, `${error.status} ${error.message}`)
  }
  return errorResponse('Something went wrong. Please try again.', 500, error)
}
