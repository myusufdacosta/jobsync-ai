# JobSync AI

An AI-powered CV and ATS analysis tool built for job seekers who want to know exactly how their CV stacks up before they apply — not after they get ghosted.

**Live app:** [jobsync-ai-three.vercel.app](https://jobsync-ai-three.vercel.app)

## What it does

Upload your CV and paste a job description, and JobSync AI:

- **Lets anyone try it without an account**: paste a CV and a job on the home page for a quick score
- **Imports job adverts from a link** (PNet, Careers24, LinkedIn, company sites), or takes pasted text
- **Scores your CV** with an ATS-style match score, broken down into skills, experience, keywords and seniority
- **Shows what you already do well**, and the keywords you're missing — with where each one could honestly go in your CV
- **Rewrites your own CV lines** for the job, side by side with the original, ready to copy
- **Writes a tailored cover letter** you can edit, rewrite in a different tone or length, and download as Word or PDF
- **Rewrites your whole CV for the job** (Pro), downloadable as Word or PDF
- **Re-scores your edited CV** against the same job, so you can see your score go up
- **Preps you for the interview** (Pro): likely questions with answers built from your own experience
- **Tracks your applications**: every analysis is saved, with a status from "applied" to "offer"

Results stream onto the screen as they're written, so there's no minute-long spinner.

## Why I built it

Most CV tools either give vague "improve your formatting" feedback or charge upfront before showing any real value. JobSync AI gives a genuinely useful free analysis, then offers a paid tier for people who want ongoing access — a pricing model that respects the job seeker's situation instead of exploiting it.

## Tech stack

- **Frontend / Backend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS
- **Database & Auth:** Supabase (Postgres, Row Level Security, column-level grants)
- **AI:** Anthropic Claude API with structured outputs and streaming
- **PDF parsing:** [unpdf](https://github.com/unjs/unpdf) (serverless build of PDF.js)
- **Billing:** Paystack subscriptions and once-off payments (built for the South African market)
- **Monitoring:** Sentry (errors) and PostHog (product analytics)
- **Testing:** Vitest
- **Deployment:** Vercel

## Key features under the hood

- **Free / Pro / pass** — 3 analyses/month free, unlimited on Pro (R99/month) or with a once-off 30-day pass (R49). Usage is claimed atomically in Postgres under a per-user lock, so parallel requests can't bypass the limit, and failed analyses are refunded.
- **Streaming structured output** — the model writes JSON that matches a schema; the API streams partial results as NDJSON and the page renders each section as it arrives.
- **Full Paystack billing lifecycle** — checkout, HMAC-verified webhooks, renewals, failed-payment handling, self-serve cancellation that keeps Pro until the paid period ends.
- **Safe link import** — job links are fetched server-side with every address (including redirects) checked against private and internal ranges; structured JobPosting data is used when the site publishes it, with an AI fallback.
- **Rate-limited anonymous previews** — per hashed IP and per day overall, checked atomically in Postgres.
- **Private by default** — analytics send only event names and scores, with autocapture and session recording off; Sentry events have request bodies stripped.
- **Locked-down data** — RLS on every table; users can read their billing state but never write it, and can update only the status and cover letter of their own analyses.
- **Tests** — webhook handling (subscriptions and passes), quota and refund logic, every AI route, link-import safety and PDF extraction.

## Running locally

```bash
npm install
npm run dev     # http://localhost:3000
npm test        # unit tests
```

Needs a `.env.local` with `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY`, `PAYSTACK_SECRET_KEY`, `PAYSTACK_PLAN_CODE` and `NEXT_PUBLIC_SITE_URL`. Database changes live in `supabase/migrations/`.

Optional: `NEXT_PUBLIC_SENTRY_DSN` (plus `SENTRY_ORG`, `SENTRY_PROJECT` and `SENTRY_AUTH_TOKEN` for readable stack traces), `NEXT_PUBLIC_POSTHOG_KEY` and `NEXT_PUBLIC_POSTHOG_HOST` (defaults to the EU region), and `PREVIEW_IP_SALT`. Monitoring and analytics are off until their keys are set.

## Screenshots

### Dashboard
![JobSync AI dashboard](Screenshots/jobsync-dashboard.png)

### CV analysis result
![CV analysis with ATS score](Screenshots/jobsync-analysis-result.png)

---

Built by [Yusuf Da Costa](https://github.com/myusufdacosta) — open to freelance and contract work.
