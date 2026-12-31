# That's Extra — operating contract

Operating contract for AI work in this repo; the global `~/AGENTS.md` still applies. Work here follows the CONVERGE cycle and delivery discipline in `FLEET.md` (windwardline/windwardline) — find → refute → verify yourself → fix → re-rank → test → update → report; enumerate the gates rather than counting them, stage explicit paths, validate before mutating, preserve standing claims, derive populations rather than curating them, and never let a harness failure read as the subject refusing. `FLEET.md` governs where it and this summary differ. That's Extra is a change-order capture and margin-recovery demo for electrical and HVAC subcontractors — landing page, live demo and How It Works. Live at thats-extra.windwardline.com.

## Stack — do not substitute without flagging

Next.js ^16.3.8 + React 19.3.0, Tailwind v4, zod, the openai SDK pointed at Groq. Vitest. Supabase is the database, reached with `pg`, and the sign-in service, reached with `@supabase/supabase-js` and `@supabase/ssr`; PGlite stands in for it in local tests. Security `overrides` in `package.json`; unfixable advisories accepted with an expiry in `osv-scanner.toml`.

## Commands

`npm run dev` · `npm test` · `npm run lint` · `npm run typecheck` · `npm run build` · `npm run eval` (live model, needs `GROQ_API_KEY`)

## Gates — CI in order

`ci.yml` runs `npm ci` → lint → typecheck → test → build as one `build` job on every push and pull request to main: Node 24 with the npm cache, a Postgres 17 service for the database tests (`TEST_DATABASE_URL`), a 15-minute timeout, read-only `contents`, and in-progress runs cancelled per ref. Push to main deploys production. `security.yml` runs Semgrep and Secret scan on PRs, pushes, and the weekly cron; Dependency scan on PRs, pushes, and both the weekly and daily crons; and Headers live after pushes and on both crons, never on PRs. The required `Secret scan` check also executes the pinned `verify-action-pins` step, so a mutable third-party `uses:` ref or a SHA/tag-comment mismatch blocks under `Secret scan`.

`production-health.yml` asks the live site daily whether it can reach its model and its database. It never runs on a pull request and is not a required check.

`claude-review.yml` runs an advisory review on every eligible same-repo PR event when `github.event.pull_request.user.login` (the stable pull-request author across reruns) is not `dependabot[bot]` and the base equals the repository's dynamic default branch. Its `Review finished` job always reports and is a required check, so a merge waits for the review to end; read the review before arming auto-merge. It deliberately calls the fleet reusable at `@main`, so one merge updates every repo. The review activates only with `CLAUDE_CODE_OAUTH_TOKEN`; fork and missing-secret events skip. Reviews bill the owner's Claude subscription, not Console credits.

`dependabot-auto-merge.yml` is byte-identical fleet-wide. It merges nothing itself; on a same-repo Dependabot PR it arms GitHub's native auto-merge, leaving the zero-bypass branch ruleset as the merge gate. It holds for a human when `allow_auto_merge` is off or the base branch has no required check, when `no-automerge` is set, when a release changed maintainers, on a 0.x minor or 0.0.x patch, when Dependabot metadata is empty or unverifiable, when the update type is unrecognised, and on a major bump. The empty-or-unverifiable metadata hold and the unrecognised-update-type hold are distinct. A merge-gate hold can occur before the lane reaches deferred-major labeling. Every hold withdraws any auto-merge armed earlier. Patch and minor bumps on ≥1.0 packages are what it arms.

Dependabot groups npm production dependencies as `production-dependencies`, npm development dependencies as `development-dependencies`, and GitHub Actions as `github-actions`. `fetch-metadata` reports the highest semver change across the entire grouped PR; one held member holds the group, and arm/hold is per grouped PR rather than per dependency. The lane mints a GitHub App token from the `FLEET_AUTOMERGE_APP_ID` and `FLEET_AUTOMERGE_PRIVATE_KEY` Dependabot secrets. Actions secrets read as empty in a Dependabot-triggered run; absent Dependabot secrets degrade to `GITHUB_TOKEN`, whose merge creates no push workflow. The run summary names the credential used. The job carries no `name:`, so the check renders exactly `dependabot-auto-merge`; it must never become a required check.

## Laws

- Navigation has one source of truth: `src/lib/nav.ts`. Header, footer and sitemap all read it; a new route is added there and nowhere else. Page titles, canonical addresses and link previews come from `pageMetadata` in `src/lib/site.ts`.
- Public pages say only what the site does today; `src/app/claims.test.ts` catches known false claims. It is a phrase list, so check new copy against the code too.
- `/api/generate` never 500s: 400 only on zod failure; Groq errors fall through to the deterministic sample generator (`source: "sample"`). The endpoint is public: it never sends email or calls an automation, because a visitor chooses the address in the report. `src/lib/live-limit.ts` bounds model calls per server instance; over the limit it answers from the sample with `limited: true`. Keep `src/lib/generator.ts` pure — no clock, no randomness, no network. Tests assert determinism, and that the output states nothing the report did not say.
- Groq config lives in `src/lib/groq.ts`: `GROQ_API_KEY` gates the live path; defaults are `openai/gpt-oss-120b`, 15 s timeout, retries off.
- The fallback hides a dead model, so three things watch the live path: `GET /api/health` looks the model up at Groq and queries the database (503 naming what failed), `production-health.yml` asserts it daily, and `npm run eval` grades real output. Change the model or the prompt only with the evals green; a new failure seen in production becomes a case in `evals/`. The key allows 8,000 tokens a minute, so the evals take about a minute.
- Company records are reached only through `asCompany`, `asOwner` or `asSignIn` in `src/lib/db/scope.ts`, and office changes only through `officeWrite`. The database enforces the scope with row-level security, so a query that forgets its company finds nothing. The browser never talks to the database, and `anon`, `authenticated` and `service_role` hold no rights on any table. Every new office function needs a case in `src/lib/office/isolation.test.ts`; it fails until there is one.
- Migrations live in `supabase/migrations/`. Each names every new table in a REVOKE or GRANT for those three roles, one statement per table. `events` has no update or delete grant, so the app cannot rewrite history.
- Database tests call `createTestDb` (`src/lib/db/testing.ts`): PGlite on a laptop, a throwaway Postgres 17 database in CI. PGlite has one connection, so tests of simultaneous changes run only where `TEST_DATABASE_URL` is set.
- Supabase proves who owns an email address and nothing else. `currentViewer` (`src/lib/auth/viewer.ts`) looks the person up in our own tables on every request, so a removal takes effect at once. Every private page and every Server Action calls `requireOwner` or `requireOffice` itself: a page's check does not protect its actions. Run an action's work through `attempt` (`src/lib/auth/attempt.ts`).
- Known and unknown addresses get the same sign-in answer, sent before either is looked up. Opening an emailed link does nothing until its button is pressed, because mail scanners open links. Never log an address, token or connection string; use `logFailure`.
- Pages under `src/app/(private)/` are noindex, stay out of `NAV`, and render on each request; a page saved by a build without sign-in would redirect forever. Previews get no database and no sign-in. Setup, limits and recovery: `docs/operations.md`.
- Vitest collects only `src/**/*.test.ts` in a node environment — a `.tsx` component test is silently ignored. Extend `vitest.config.ts` before writing one.
- Security headers are platform-applied from `vercel.json` — the house seven-header set, CSP on craft's Next.js shape. The demo form is JS-handled (`onSubmit` + fetch to `/api/generate` under `connect-src 'self'`), so `form-action 'none'` holds; `src/lib/security-headers.test.ts` enforces the set. After a deploy, verify live: `curl -sI https://thats-extra.windwardline.com`.
- Zapier/Resend/DMARC runbook, disconnected from this app: `docs/zapier/zap-setup.md`.

## Declared gates

The machine-readable gate set. `scripts/fleet-conformance.sh` requires this block
and the workspace done-gate hook runs every `gate:` line before a session may
finish, so what runs is what is written here rather than what a hook guessed from
`package.json`. Each key states its own boundary: `gate:` runs at session end and
must be local and quick; `release:` runs before a pull request and may be slow;
`cadence:` is scheduled or needs the live machine and is run by neither.

```fleet-gates
gate: npm run lint
gate: npm run typecheck
gate: npm test
gate: npm run build
release: wl-secret groq-api-key=GROQ_API_KEY -- npm run eval
```
