# That's Extra

Live: **[thats-extra.windwardline.com](https://thats-extra.windwardline.com)**

![That's Extra's hero in its dark-first theme: Every "Can You Just…" Should Come With a Change Order — beside the five steps from request to paperwork](docs/readme-hero.png)

**Every "Can You Just..." Has a Price.**

That's Extra helps commercial electrical and HVAC subcontractors bill the extra work they are
asked to do. A foreman files a field report, AI drafts a change request from it, and the office
reviews and sends it. Today the site is a public demo of the drafting step: it saves nothing and
sends nothing.

## Architecture

| Route | Purpose |
|---|---|
| `/` | Landing page — hero, problem, three steps, a sample report and the letter it becomes, benefits |
| `/demo` | Field report form → generated change request package (`?sample=1` prefills the Midtown scenario) |
| `/workflow` | How It Works: what goes into each step and what comes out |
| `/sitemap.xml`, `/robots.txt`, `/opengraph-image` | Search and link previews, built from `src/lib/nav.ts` and `src/lib/site.ts` |
| `POST /api/generate` | Change request generation — Groq with deterministic fallback |
| `/signin`, `/signin/confirm` | Sign-in by emailed link |
| `/app` | A company's jobs and people, for its office |
| `/owner` | Companies and who has access, for whoever runs the site |
| `GET /api/health` | Whether production can reach its model and database: 200, or 503 with what failed |

`/proposal` and `/contract` were template pages. They now redirect home.

**Limits.** `/api/generate` is public, so it calls nothing but the model and it is bounded: every
field has a maximum length, bodies over 32,000 characters are refused, and each visitor gets five
live drafts per ten minutes and ten a day, with 40 a day overall. Past a limit the sample generator
answers. A few callers can still use up the overall cap. The counts live in server memory, so each
running instance keeps its own.

**Generation flow:**

```
Form (zod-validated) → POST /api/generate
                          ├─ invalid body ──────────────→ 400
                          ├─ GROQ_API_KEY set and visitor within the live limit?
                          │    ├─ yes → Groq (15s timeout, JSON schema-validated)
                          │    │          ├─ ok ────────→ 200 { source: "groq", pkg }
                          │    │          └─ any error ─→ falls through ↓
                          │    └─ no ─────────────────────↓
                          └─ deterministic generator ───→ 200 { source: "sample", pkg }
```

**A failed model call never breaks the demo.** The fallback generator (`src/lib/generator.ts`) is pure and
deterministic — it builds a realistic, trade-aware package from the actual form inputs with
no network, no clock, no randomness. The UI reports the source honestly: an amber **Live AI**
badge or a neutral **Sample Mode** badge. Stack: Next.js (App Router), TypeScript, Tailwind
CSS v4, zod, Supabase (Postgres and sign-in), Vitest.

## Setup

```bash
npm install
cp .env.example .env.local   # optional — the app runs fully without it
npm run dev                  # http://localhost:3000
```

Set `GROQ_API_KEY` in `.env.local` to enable live AI generation. Without it, the demo
runs in Sample Mode. Sign-in needs the variables in [docs/operations.md](docs/operations.md);
without them `/signin` says it isn't working and everything public still runs.

## Testing

```bash
npm test           # Vitest — schemas, generator, API fallback behavior
npm run typecheck  # tsc --noEmit
npm run lint       # eslint
npm run build      # production build
npm run eval       # live-model evals; needs GROQ_API_KEY
```

Unit tests cover the real logic: the shared zod schemas, the deterministic generator
(schema-validity, determinism, fact-weaving, trade-awareness), the live limiter, and
the `/api/generate` paths (invalid or oversized body, no key, success, failure → fallback, over
the limit → fallback, and no outbound call to any automation). Page tests hold
the navigation, the link previews, one main heading per page, and a list of
claims public pages must not make. Layout is checked in a browser.

The evals grade four live generations: the report's facts survive, no price or placeholder is
invented, and instructions typed into a report are ignored. A daily workflow checks that
production still reaches its model and database.

Database tests run every migration on PGlite, or on Postgres 17 in CI. They try to cross from one
company to another through every table and every office function.

## Deployment (Vercel)

Live at [thats-extra.windwardline.com](https://thats-extra.windwardline.com). The repo is
connected to Vercel; pushes to `main` deploy to production automatically. `GROQ_API_KEY`
is set in the Vercel project's environment variables. The database and sign-in are covered in
[docs/operations.md](docs/operations.md). Previews get neither.
