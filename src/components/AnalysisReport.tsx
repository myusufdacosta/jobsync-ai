'use client'

import { type ReactNode } from 'react'
import CopyButton from '@/components/CopyButton'
import { BREAKDOWN_LABELS, jobLabel, scoreTone, type PartialAnalysis } from '@/lib/analysis'

const card = 'bg-white/5 border border-white/10 rounded-2xl p-6 sm:p-8'

function Skeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="space-y-2 animate-pulse" aria-hidden>
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="h-3 rounded bg-white/10" style={{ width: `${90 - i * 15}%` }} />
      ))}
    </div>
  )
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className={card}>
      <div className="mb-4">
        <h2 className="text-white font-semibold">{title}</h2>
        {hint && <p className="text-white/40 text-sm mt-1">{hint}</p>}
      </div>
      {children}
    </section>
  )
}

const nonEmpty = <T,>(items: (T | undefined)[] | undefined) => (items ?? []).filter((x): x is T => x != null)

/**
 * Renders an analysis. Works with a partial result while it streams in:
 * sections appear as soon as their data arrives, with placeholders after the
 * part being written. `coverLetter` replaces the plain cover letter section
 * (the results page passes the editable version).
 */
export default function AnalysisReport({
  analysis,
  streaming = false,
  coverLetter,
  header,
}: {
  analysis: PartialAnalysis
  streaming?: boolean
  coverLetter?: ReactNode
  header?: ReactNode
}) {
  const score = analysis.ats_score
  const tone = scoreTone(score ?? 0)
  const breakdown = nonEmpty(analysis.score_breakdown)
  const strengths = nonEmpty(analysis.strengths)
  const keywords = nonEmpty(analysis.missing_keywords).filter((k) => k.keyword)
  const rewrites = nonEmpty(analysis.bullet_rewrites).filter((r) => r.original)
  const others = nonEmpty(analysis.other_improvements)

  // While streaming, everything after the last section with data is still to come.
  const reached = {
    breakdown: breakdown.length > 0 || strengths.length > 0 || keywords.length > 0,
    strengths: strengths.length > 0 || keywords.length > 0,
    keywords: keywords.length > 0 || rewrites.length > 0,
    rewrites: rewrites.length > 0 || others.length > 0,
    others: others.length > 0 || analysis.cover_letter != null,
  }
  const pending = (key: keyof typeof reached) => streaming && !reached[key]

  return (
    <div className="space-y-6">
      {/* Score */}
      <section className={`border rounded-2xl p-6 sm:p-8 ${score != null ? tone.panel : 'bg-white/5 border-white/10'}`}>
        <div className="flex items-start justify-between gap-6">
          <div className="min-w-0">
            <p className="text-white/50 text-xs font-medium uppercase tracking-wider mb-1">
              {analysis.job_title ? jobLabel(analysis) : 'ATS score'}
            </p>
            {score != null ? (
              <div className={`text-6xl font-bold ${tone.text}`}>
                {score}<span className="text-2xl text-white/30">/100</span>
              </div>
            ) : (
              <div className="text-6xl font-bold text-white/20 animate-pulse">--</div>
            )}
            {analysis.verdict ? (
              <p className="text-white/70 text-sm mt-3 leading-relaxed">{analysis.verdict}</p>
            ) : streaming ? (
              <div className="mt-3"><Skeleton lines={2} /></div>
            ) : null}
          </div>
          {header}
        </div>

        {(breakdown.length > 0 || pending('breakdown')) && (
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {breakdown.length > 0
              ? breakdown.map((b, i) => {
                  const t = scoreTone(b.score ?? 0)
                  return (
                    <div key={b.label ?? i}>
                      <div className="flex justify-between text-sm mb-1">
                        <span className="text-white/80">{b.label}</span>
                        <span className={t.text}>{b.score ?? ''}</span>
                      </div>
                      <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                        <div className={`h-full rounded-full transition-all duration-500 ${t.bar}`} style={{ width: `${b.score ?? 0}%` }} />
                      </div>
                      {b.note && <p className="text-white/40 text-xs mt-1">{b.note}</p>}
                    </div>
                  )
                })
              : BREAKDOWN_LABELS.map((label) => (
                  <div key={label} className="animate-pulse">
                    <div className="text-sm text-white/40 mb-1">{label}</div>
                    <div className="h-2 rounded-full bg-white/10" />
                  </div>
                ))}
          </div>
        )}
      </section>

      {(strengths.length > 0 || pending('strengths')) && (
        <Section title="What you already do well">
          {strengths.length > 0 ? (
            <ul className="space-y-2">
              {strengths.map((s, i) => (
                <li key={i} className="flex gap-3 text-white/70 text-sm leading-relaxed">
                  <span className="text-green-400 shrink-0">✓</span>{s}
                </li>
              ))}
            </ul>
          ) : <Skeleton />}
        </Section>
      )}

      {(keywords.length > 0 || pending('keywords')) && (
        <Section title="Missing keywords" hint="Terms the job asks for that your CV doesn't mention — and where they could honestly go.">
          {keywords.length > 0 ? (
            <ul className="space-y-3">
              {keywords.map((k, i) => (
                <li key={i} className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-3">
                  <span className="self-start shrink-0 bg-red-500/10 border border-red-500/20 text-red-300 px-3 py-1 rounded-lg text-sm font-medium">
                    {k.keyword}
                  </span>
                  {k.where_to_add && <span className="text-white/50 text-sm leading-relaxed">{k.where_to_add}</span>}
                </li>
              ))}
            </ul>
          ) : <Skeleton />}
        </Section>
      )}

      {(rewrites.length > 0 || pending('rewrites')) && (
        <Section title="Rewrite these lines" hint="Lines from your CV, rewritten for this job. Copy the new version straight into your CV.">
          {rewrites.length > 0 ? (
            <ol className="space-y-5">
              {rewrites.map((r, i) => (
                <li key={i} className="space-y-2">
                  <p className="text-white/40 text-sm line-through decoration-white/20">{r.original}</p>
                  {r.improved ? (
                    <div className="flex items-start gap-3 bg-purple-500/10 border border-purple-500/20 rounded-xl p-3">
                      <p className="text-white text-sm leading-relaxed flex-1">{r.improved}</p>
                      <CopyButton text={r.improved} />
                    </div>
                  ) : <Skeleton lines={1} />}
                  {r.why && <p className="text-white/40 text-xs">{r.why}</p>}
                </li>
              ))}
            </ol>
          ) : <Skeleton lines={4} />}
        </Section>
      )}

      {(others.length > 0 || pending('others')) && (
        <Section title="Other improvements">
          {others.length > 0 ? (
            <ul className="space-y-3">
              {others.map((o, i) => (
                <li key={i} className="flex gap-3 text-white/70 text-sm leading-relaxed whitespace-pre-wrap">
                  <span className="text-purple-400 shrink-0">→</span>{o}
                </li>
              ))}
            </ul>
          ) : <Skeleton />}
        </Section>
      )}

      {coverLetter ?? ((analysis.cover_letter || streaming) && (
        <Section title="Cover letter">
          {analysis.cover_letter ? (
            <p className="text-white/70 text-sm leading-relaxed whitespace-pre-wrap">
              {analysis.cover_letter}
              {streaming && <span className="inline-block w-2 h-4 ml-0.5 bg-purple-400 animate-pulse align-middle" />}
            </p>
          ) : <Skeleton lines={5} />}
        </Section>
      ))}
    </div>
  )
}
