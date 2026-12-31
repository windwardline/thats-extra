# That's Extra

Live: **[thats-extra.windwardline.com](https://thats-extra.windwardline.com)**

![That's Extra's hero in its dark-first theme: Every "Can You Just…" Should Come With a Change Order — beside the how-the-money-gets-home rail](docs/readme-hero.png)

**Every "Can You Just..." Has a Price.**

That's Extra is an AI-powered margin recovery platform for commercial electrical and HVAC
subcontractors. Field crews capture extra-work evidence in a two-minute report; AI drafts a
professional change request from it before extra work becomes free work. The documented Zapier
workflow adds the document, the PM email, and the log in a client's own accounts; the public
demo runs the drafting step only and sends nothing. This repo is the presentation-ready
SaaS web app: landing page, live demo, automation documentation, and the written
deliverables (proposal + contract templates).

## Architecture

| Route | Purpose |
|---|---|
| `/` | Landing page — hero, problem, solution, workflow, live sample output, benefits |
| `/demo` | Field report form → generated change request package (`?sample=1` prefills the Midtown scenario) |
| `/workflow` | The Zapier automation explained step by step, with credential placeholders |
| `/proposal` | Consulting proposal template (screen + print-to-PDF) |
| `/contract` | Professional services agreement template (screen + print-to-PDF) |
| `POST /api/generate` | Change request generation — Groq with deterministic fallback |
| `GET /api/health` | Whether production can reach its model: 200, or 503 with the reason |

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
CSS v4, zod, Vitest.

## Setup

```bash
npm install
cp .env.example .env.local   # optional — the app runs fully without it
npm run dev                  # http://localhost:3000
```

Set `GROQ_API_KEY` in `.env.local` to enable live AI generation. Without it, the demo
runs in Sample Mode.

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
the limit → fallback, and no outbound call to any automation). Presentational pages
are verified by typecheck + lint + build + browser checks.

The evals grade four live generations: the report's facts survive, no price or placeholder is
invented, and instructions typed into a report are ignored. A daily workflow checks that
production still reaches its model.

## Deployment (Vercel)

Live at [thats-extra.windwardline.com](https://thats-extra.windwardline.com). The repo is
connected to Vercel; pushes to `main` deploy to production automatically. `GROQ_API_KEY`
is set in the Vercel project's environment variables.

No other configuration is required — there is no database and no server state.

## Presentation notes (demo run-of-show)

1. **Open `/` (~2 min).** Narrate the problem, not the product: read the "can you just"
   quotes, walk the cost chain, land on the kicker. Scroll through the workflow strip —
   it's the 30-second version of the pitch.
2. **Open `/workflow` (~2 min).** The automation story: one Zap, seven steps. Point at the
   amber credential chips — "everywhere you see one of these is a key you'd plug in on
   day one." Close on the note that the public demo runs step 3 only.
3. **Open `/demo?sample=1` and generate live (~2 min).** The form arrives pre-filled with
   the Midtown scenario. Hit Generate, let the package render, scroll the output slowly —
   this is the money shot. Show the copy buttons and Print / Save PDF.
4. **Show `/proposal` and `/contract` (~1 min each).** The written deliverables. Hit
   Print / Save PDF on one of them to show they produce clean client-ready documents.

**If the Wi-Fi dies:** the form shows an error and keeps what was typed, as long as the page
stays open. The Sample Mode fallback runs on the server, so it covers a failed model call, not a
lost connection. Tether to a phone, or keep a saved PDF of a package to show.
