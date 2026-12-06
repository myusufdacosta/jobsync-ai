'use client'

import { useEffect, useState, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import AppShell, { BackLink, CenteredMessage } from '@/components/AppShell'
import AnalysisReport from '@/components/AnalysisReport'
import CoverLetterPanel from '@/components/CoverLetterPanel'
import InterviewPrepPanel from '@/components/InterviewPrepPanel'
import StatusSelect from '@/components/StatusSelect'
import TailoredCvPanel from '@/components/TailoredCvPanel'
import RescorePanel from '@/components/RescorePanel'
import { jobLabel, rowToAnalysis, type AnalysisRow, type Rescore } from '@/lib/analysis'

const COLUMNS =
  'id, cv_id, created_at, job_title, company, ats_score, missing_keywords, optimized_cv, cover_letter, ' +
  'result, status, interview_prep, cover_letter_regenerations, tailored_cv, rescore_count'

function ResultsContent() {
  const [row, setRow] = useState<AnalysisRow | null>(null)
  const [isPro, setIsPro] = useState(false)
  const [rescores, setRescores] = useState<Rescore[]>([])
  const [draft, setDraft] = useState('')
  const [loading, setLoading] = useState(true)
  const searchParams = useSearchParams()
  const router = useRouter()
  const [supabase] = useState(createClient)
  const id = searchParams.get('id')

  useEffect(() => {
    const load = async () => {
      if (!id) { setLoading(false); return }

      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/login'); return }

      const [{ data }, { data: usage }, { data: rescoreRows }] = await Promise.all([
        supabase.from('analyses').select(COLUMNS).eq('id', id).eq('user_id', user.id).maybeSingle(),
        supabase.rpc('get_usage'),
        supabase
          .from('rescores')
          .select('id, created_at, ats_score, score_breakdown, missing_keywords, summary')
          .eq('analysis_id', id)
          .order('created_at', { ascending: true }),
      ])
      setRow(data as AnalysisRow | null)
      setRescores((rescoreRows ?? []) as Rescore[])
      setIsPro(Boolean(usage?.is_pro))
      setLoading(false)
    }
    load()
  }, [id, supabase, router])

  if (loading) return <CenteredMessage><span className="animate-pulse">Loading your results...</span></CenteredMessage>
  if (!row) return <CenteredMessage>No results found.</CenteredMessage>

  const analysis = rowToAnalysis(row)
  const title = jobLabel(row)

  return (
    <AppShell right={<BackLink label="← Back to Dashboard" />}>
      <div className="max-w-3xl mx-auto px-4 sm:px-8 py-12 space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-white mb-2">Your CV Analysis</h1>
          <p className="text-white/50">
            {new Date(row.created_at).toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
        </div>

        <AnalysisReport
          analysis={analysis}
          header={<StatusSelect analysisId={row.id} initial={row.status ?? 'saved'} />}
          coverLetter={
            row.cover_letter ? (
              <CoverLetterPanel
                analysisId={row.id}
                initialLetter={row.cover_letter}
                regenerationsUsed={row.cover_letter_regenerations ?? 0}
                isPro={isPro}
                fileName={`Cover letter - ${title}`}
              />
            ) : undefined
          }
        />

        <TailoredCvPanel
          analysisId={row.id}
          initial={row.tailored_cv}
          isPro={isPro}
          fileName={`CV - ${title}`}
          onRescore={(text) => {
            setDraft(text)
            document.getElementById('rescore')?.scrollIntoView({ behavior: 'smooth' })
          }}
        />

        <RescorePanel
          analysisId={row.id}
          originalScore={row.ats_score}
          initial={rescores}
          used={row.rescore_count ?? 0}
          isPro={isPro}
          draft={draft}
          onDraftChange={setDraft}
        />

        <InterviewPrepPanel analysisId={row.id} initial={row.interview_prep} isPro={isPro} />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Link
            href={`/analysis?cv=${row.cv_id}`}
            className="text-center bg-purple-600 hover:bg-purple-500 text-white font-semibold py-4 rounded-xl transition-colors"
          >
            Try Another Job
          </Link>
          <Link
            href="/upload"
            className="text-center bg-white/5 hover:bg-white/10 border border-white/10 text-white font-semibold py-4 rounded-xl transition-colors"
          >
            Use a Different CV
          </Link>
        </div>
      </div>
    </AppShell>
  )
}

export default function ResultsPage() {
  return (
    <Suspense fallback={<CenteredMessage><span className="animate-pulse">Loading...</span></CenteredMessage>}>
      <ResultsContent />
    </Suspense>
  )
}
