import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export async function POST(request: NextRequest) {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  try {
    const { cvId, jobDescription } = await request.json()

    const { data: cvData, error: cvError } = await supabase
      .from('cvs')
      .select('file_url')
      .eq('id', cvId)
      .single()

    if (cvError || !cvData) {
      return NextResponse.json({ error: 'CV not found: ' + cvError?.message }, { status: 404 })
    }

    const { data: fileData, error: fileError } = await supabase.storage
      .from('cvs')
      .download(cvData.file_url)

    if (fileError || !fileData) {
      return NextResponse.json({ error: 'Could not download CV: ' + fileError?.message }, { status: 500 })
    }

    const cvText = await fileData.text()

    const prompt = `You are an expert CV analyzer and career coach. Analyze this CV against the job description and return ONLY a JSON object with no markdown, no code blocks, just raw JSON.

CV Content:
${cvText}

Job Description:
${jobDescription}

Return this exact JSON structure:
{
  "ats_score": <number 0-100>,
  "missing_keywords": [<list of important keywords from job description missing in CV>],
  "summary_improvement": "<improved professional summary>",
  "experience_improvements": "<specific suggestions to improve work experience section>",
  "skills_to_add": [<list of skills to add>],
  "cover_letter": "<a tailored cover letter for this role>"
}`

    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.GROQ_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        messages: [{ role: 'user', content: prompt }],
      }),
    })

    const aiData = await response.json()
    const text = aiData.choices?.[0]?.message?.content

    if (!text) {
      return NextResponse.json({ error: 'No response from AI: ' + JSON.stringify(aiData) }, { status: 500 })
    }

    let analysis
    try {
      analysis = JSON.parse(text)
    } catch {
      const jsonMatch = text.match(/\{[\s\S]*\}/)
      if (jsonMatch) {
        analysis = JSON.parse(jsonMatch[0])
      } else {
        return NextResponse.json({ error: 'Failed to parse AI response: ' + text }, { status: 500 })
      }
    }

    const { data: savedAnalysis, error: saveError } = await supabase
      .from('analyses')
      .insert({
        user_id: null,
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
      return NextResponse.json({ error: 'Could not save analysis: ' + saveError.message }, { status: 500 })
    }

    return NextResponse.json({ analysisId: savedAnalysis?.id, ...analysis })

  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}