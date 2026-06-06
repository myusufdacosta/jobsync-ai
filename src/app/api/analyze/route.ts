import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export const maxDuration = 30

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

    const arrayBuffer = await fileData.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)

    let cvText = ''
    try {
      const pdfParse = require('pdf-parse')
      const pdfData = await pdfParse(buffer)
      cvText = pdfData.text.slice(0, 3000)
    } catch {
      cvText = buffer.toString('utf-8').replace(/[^\x20-\x7E\n]/g, ' ').slice(0, 3000)
    }

    const jobText = jobDescription.slice(0, 2000)

    const prompt = `Analyze this CV against the job description. Return ONLY raw JSON, no markdown, no code blocks.

CV Content:
${cvText}

Job Description:
${jobText}

Return exactly this JSON structure:
{"ats_score":75,"missing_keywords":["keyword1","keyword2"],"summary_improvement":"improved summary here","experience_improvements":"specific suggestions here","skills_to_add":["skill1","skill2"],"cover_letter":"full cover letter here"}`

    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.GROQ_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 1500,
        temperature: 0.3,
      }),
    })

    const aiData = await response.json()
    const text = aiData.choices?.[0]?.message?.content

    if (!text) {
      return NextResponse.json({ error: 'No response from AI: ' + JSON.stringify(aiData) }, { status: 500 })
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