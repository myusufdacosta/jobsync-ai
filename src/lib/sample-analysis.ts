import type { PartialAnalysis } from '@/lib/analysis'

// A made-up example shown on the landing page. The candidate and company
// are fictional.
export const SAMPLE_ANALYSIS: PartialAnalysis = {
  job_title: 'Junior Data Analyst',
  company: 'Example Retail Group',
  ats_score: 64,
  verdict:
    'Solid Excel and reporting background, but the CV undersells SQL and never mentions Power BI, which the role lists first.',
  score_breakdown: [
    { label: 'Skills', score: 58, note: 'SQL is there but buried; no BI tool named.' },
    { label: 'Experience', score: 72, note: 'Two years of reporting work maps well to the role.' },
    { label: 'Keywords', score: 51, note: 'Several must-have terms are missing.' },
    { label: 'Seniority', score: 80, note: 'Right level for a junior position.' },
  ],
  strengths: [
    'Clear, measurable results in your current role (weekly sales reports used by 12 store managers).',
    'Relevant BCom Information Systems degree.',
  ],
  missing_keywords: [
    { keyword: 'Power BI', where_to_add: 'Your dashboards at your current job — name the tool you built them in, if it was Power BI.' },
    { keyword: 'Data cleaning', where_to_add: 'Add to the stock-reconciliation bullet, which is data cleaning in practice.' },
    { keyword: 'Stakeholder reporting', where_to_add: 'Your summary line, alongside the store-manager reports.' },
  ],
  bullet_rewrites: [
    {
      original: 'Made weekly sales reports in Excel.',
      improved: 'Built weekly sales reports in Excel and SQL for 12 store managers, cutting report preparation time from a day to two hours.',
      why: 'Names SQL, shows who used it, and adds a result.',
    },
  ],
}
