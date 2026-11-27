import { NextRequest, NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { createClient } from '@/lib/server'
import { claimAnalysisSlot, refundAnalysisSlot } from '@/lib/check-limit'

export const maxDuration = 30

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })

export async function POST(request: NextRequest) {
  // Authenticated, cookie-aware Supabase client (was: anon client with no session)
  const supabase = await createClient()
  // Set once a usage slot is claimed; refunded on any later failure.
  let usageId: string | null = null

  try {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    const { cvId, jobDescription } = await request.json()

    if (!cvId || typeof cvId !== 'string') {
      return NextResponse.json({ error: 'Missing or invalid cvId' }, { status: 400 })
    }
    if (!jobDescription || typeof jobDescription !== 'string' || !jobDescription.trim()) {
      return NextResponse.json({ error: 'Missing job description' }, { status: 400 })
    }

    // Ownership check: was previously missing entirely, so any user could
    // pass any cvId and read someone else's CV text into the analysis.
    const { data: cvData, error: cvError } = await supabase
      .from('cvs')
      .select('file_url, extracted_text')
      .eq('id', cvId)
      .eq('user_id', user.id)
      .single()

    if (cvError || !cvData) {
      return NextResponse.json({ error: 'CV not found: ' + cvError?.message }, { status: 404 })
    }

    const cvText = cvData.extracted_text || ''

    if (!cvText) {
      return NextResponse.json({ error: 'No CV text found. Please re-upload your CV.' }, { status: 400 })
    }

    // Claim a slot only once the request is known to be valid. The check and
    // the usage record are one atomic step, so parallel requests can't all
    // pass a free-tier check that happens before the slow AI call.
    const claim = await claimAnalysisSlot(supabase)
    if (!claim.allowed) {
      return NextResponse.json(
        {
          error: `You've used all ${claim.limit} free analyses this month. Upgrade to Pro for unlimited analyses.`,
          limitReached: true,
        },
        { status: 402 } // 402 Payment Required — a real HTTP status, fits well here
      )
    }
    usageId = claim.usageId

    const jobText = jobDescription.slice(0, 2000)

    const prompt = `Analyze this CV against the job description. Return ONLY raw JSON, no markdown, no code blocks.

CV Content:
${cvText.slice(0, 3000)}

Job Description:
${jobText}

Return exactly this JSON structure:
{"ats_score":75,"missing_keywords":["keyword1","keyword2"],"summary_improvement":"improved summary here","experience_improvements":"specific suggestions here","skills_to_add":["skill1","skill2"],"cover_letter":"full cover letter here"}`

    const aiResponse = await anthropic.messages.create({
      model: 'claude-sonnet-5',
      max_tokens: 3000,
      messages: [{ role: 'user', content: prompt }],
    })

    const textBlock = aiResponse.content.find((block) => block.type === 'text')
    const text = textBlock && 'text' in textBlock ? textBlock.text : undefined

    if (!text) {
      await refundAnalysisSlot(usageId)
      return NextResponse.json({ error: 'No response from AI' }, { status: 500 })
    }

    let analysis
    try {
      const cleaned = text.replace(/```json|```/g, '').trim()
      analysis = JSON.parse(cleaned)
    } catch {
      const jsonMatch = text.match(/\{[\s\S]*\}/)
      if (jsonMatch) {
        analysis = JSON.parse(jsonMatch[0])
      } else {
        await refundAnalysisSlot(usageId)
        return NextResponse.json({ error: 'Failed to parse AI response: ' + text }, { status: 500 })
      }
    }

    const { data: savedAnalysis, error: saveError } = await supabase
      .from('analyses')
      .insert({
        user_id: user.id,
        cv_id: cvId,
        job_description: jobDescription,
        ats_score: analysis.ats_score,
        missing_keywords: analysis.missing_keywords,
        optimized_cv: analysis.experience_improvements,
        cover_letter: analysis.cover_letter,
      })
      .select('id')
      .single()

    if (saveError) {
      await refundAnalysisSlot(usageId)
      return NextResponse.json({ error: 'Could not save analysis: ' + saveError.message }, { status: 500 })
    }

    return NextResponse.json({ analysisId: savedAnalysis?.id, ...analysis })

  } catch (error: unknown) {
    await refundAnalysisSlot(usageId)
    const message = error instanceof Error ? error.message : 'Unknown error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
