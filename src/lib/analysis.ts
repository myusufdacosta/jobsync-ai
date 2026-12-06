// The shape of an analysis, shared by the API (structured output schema),
// the database (analyses.result jsonb) and every page that renders one.

export const BREAKDOWN_LABELS = ['Skills', 'Experience', 'Keywords', 'Seniority'] as const

export type BreakdownItem = { label: (typeof BREAKDOWN_LABELS)[number]; score: number; note: string }
export type MissingKeyword = { keyword: string; where_to_add: string }
export type BulletRewrite = { original: string; improved: string; why: string }

export type AnalysisResult = {
  job_title: string
  company: string
  ats_score: number
  verdict: string
  score_breakdown: BreakdownItem[]
  strengths: string[]
  missing_keywords: MissingKeyword[]
  bullet_rewrites: BulletRewrite[]
  other_improvements: string[]
  cover_letter: string
}

// What's stored in analyses.result (the rest lives in its own columns).
export type StoredResult = Pick<
  AnalysisResult,
  'verdict' | 'score_breakdown' | 'strengths' | 'missing_keywords' | 'bullet_rewrites' | 'other_improvements'
>

export type DeepPartial<T> = T extends (infer U)[]
  ? DeepPartial<U>[]
  : T extends object
    ? { [K in keyof T]?: DeepPartial<T[K]> }
    : T

export type PartialAnalysis = DeepPartial<AnalysisResult>

export const APPLICATION_STATUSES = [
  { value: 'saved', label: 'Not applied yet' },
  { value: 'applied', label: 'Applied' },
  { value: 'interviewing', label: 'Interviewing' },
  { value: 'offer', label: 'Offer' },
  { value: 'rejected', label: 'Rejected' },
] as const
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number]['value']

export const COVER_LETTER_TONES = ['formal', 'warm', 'concise'] as const
export const COVER_LETTER_LENGTHS = ['short', 'standard', 'long'] as const
// Cover letter rewrites per analysis. Generous for Pro, a taste for free
// users. These don't count against the monthly analysis quota.
export const REGENERATION_LIMITS = { free: 2, pro: 10 } as const

export type CoverLetterTone =(typeof COVER_LETTER_TONES)[number]
export type CoverLetterLength = (typeof COVER_LETTER_LENGTHS)[number]

export type InterviewQuestion = { question: string; why_they_ask: string; suggested_answer: string }
export type InterviewPrep = { questions: InterviewQuestion[] }

// A row from public.analyses as the app reads it.
export type AnalysisRow = {
  id: string
  cv_id: string
  created_at: string
  job_title: string | null
  company: string | null
  ats_score: number
  missing_keywords: string[] | null
  optimized_cv: string | null
  cover_letter: string | null
  result: StoredResult | null
  status: ApplicationStatus
  interview_prep: InterviewPrep | null
  cover_letter_regenerations: number
  tailored_cv: TailoredCv | null
  rescore_count: number
}

// Turns a saved row into the shape the report renders. Older rows have no
// structured result, so their single improvements paragraph is shown instead.
export function rowToAnalysis(row: AnalysisRow): PartialAnalysis {
  return {
    job_title: row.job_title ?? undefined,
    company: row.company ?? undefined,
    ats_score: row.ats_score,
    cover_letter: row.cover_letter ?? undefined,
    ...(row.result ?? {
      missing_keywords: (row.missing_keywords ?? []).map((keyword) => ({ keyword, where_to_add: '' })),
      other_improvements: row.optimized_cv ? [row.optimized_cv] : [],
    }),
  }
}

export function scoreTone(score: number) {
  if (score >= 70) return { text: 'text-green-400', bar: 'bg-green-400', panel: 'bg-green-400/10 border-green-400/20' }
  if (score >= 40) return { text: 'text-yellow-400', bar: 'bg-yellow-400', panel: 'bg-yellow-400/10 border-yellow-400/20' }
  return { text: 'text-red-400', bar: 'bg-red-400', panel: 'bg-red-400/10 border-red-400/20' }
}

export function jobLabel(a: { job_title?: string | null; company?: string | null }) {
  const title = a.job_title?.trim() || 'Untitled role'
  return a.company?.trim() ? `${title} · ${a.company.trim()}` : title
}

// A full CV rewritten for one job (Pro). Built only from the original CV.
export type TailoredCvEntry = { heading: string; subheading: string; bullets: string[] }
export type TailoredCvSection = { title: string; entries: TailoredCvEntry[] }
export type TailoredCv = {
  name: string
  contact_line: string
  summary: string
  sections: TailoredCvSection[]
  changes: string[]
}

// Plain-text version, for re-scoring or pasting elsewhere.
export function tailoredCvToText(cv: TailoredCv) {
  const lines: string[] = [cv.name, cv.contact_line, '', cv.summary]
  for (const section of cv.sections) {
    lines.push('', section.title.toUpperCase())
    for (const entry of section.entries) {
      if (entry.heading) lines.push(entry.heading)
      if (entry.subheading) lines.push(entry.subheading)
      for (const bullet of entry.bullets) lines.push(`• ${bullet}`)
    }
  }
  return lines.filter((l, i, all) => !(l === '' && all[i - 1] === '')).join('\n').trim()
}

// The same job scored again against an edited CV.
export type Rescore = {
  id: string
  created_at: string
  ats_score: number
  score_breakdown: BreakdownItem[]
  missing_keywords: string[]
  summary: string
}
export const RESCORE_LIMITS = { free: 3, pro: 20 } as const
