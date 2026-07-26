# JobSync AI

An AI-powered CV and ATS analysis tool built for job seekers who want to know exactly how their CV stacks up before they apply — not after they get ghosted.

**Live app:** [jobsync-ai-three.vercel.app](https://jobsync-ai-three.vercel.app)

## What it does

Upload your CV and a job description, and JobSync AI:

- Scores your CV against the job description using an ATS-style compatibility score
- Flags missing keywords the job description expects but your CV doesn't have
- Suggests specific, actionable improvements — not generic advice
- Generates a tailored cover letter based on both documents

## Why I built it

Most CV tools either give vague "improve your formatting" feedback or charge upfront before showing any real value. JobSync AI gives a genuinely useful free analysis, then offers a paid tier for people who want ongoing access — a pricing model that respects the job seeker's situation instead of exploiting it.

## Tech stack

- **Frontend / Backend:** Next.js, TypeScript
- **Database & Auth:** Supabase (Postgres, Row Level Security)
- **AI:** Anthropic Claude API — CV parsing, scoring, and cover letter generation
- **PDF parsing:** pdf-parse, with a custom fix for Vercel serverless compatibility
- **Billing:** Paystack subscription integration (built for the South African market — card billing, webhook-driven subscription lifecycle, self-serve cancellation)
- **Deployment:** Vercel

## Key features under the hood

- **Free / Pro tiers** — 3 analyses/month free, unlimited on Pro (R99/month)
- **Full Paystack billing lifecycle** — checkout, webhook-verified subscription activation, cancellation, and a public refund policy page
- **Secure webhook handling** — HMAC signature verification, service-role Supabase writes to bypass RLS safely for server-side events
- **Serverless-safe PDF parsing** — solved a real production bug where `pdf-parse` v2 failed on Vercel due to missing native dependencies, by pinning to v1.1.1 with a direct lib import

## Status

Live in production with working end-to-end billing (checkout → webhook → database → dashboard). Actively maintained.

## Screenshots

*(add a screenshot or two of the dashboard and analysis result here)*

---

Built by [Yusuf Da Costa](https://github.com/myusufdacosta) — open to freelance and contract work.

## Screenshots

### Dashboard
![JobSync AI dashboard](Screenshots/jobsync-dashboard.png)

### CV analysis result
![CV analysis with ATS score](Screenshots/jobsync-analysis-result.png)
