# That's Extra

Live: **[thats-extra.windwardline.com](https://thats-extra.windwardline.com)**. The
[demo](https://thats-extra.windwardline.com/demo) needs no account.

![The home page: "Every 'can you just' should come with a change order," beside a filled-in ticket stamped with the superintendent's answer](docs/readme-hero.png)

Electrical and HVAC subcontractors do extra work because a superintendent asked for it in passing.
Weeks later nobody remembers who asked, and it goes unpaid. That's Extra gets the answer while
everyone is still standing there.

1. **The foreman** opens the job's link and writes down what was asked for, who asked, and where.
2. **The superintendent** gets a text from the foreman's own phone, with a link to one page, and
   answers "Yes, I asked for this" or "That's not right."
3. **The office** gets a change order with that answer printed from the record, sets the price, and
   tracks what was submitted, approved and paid. Its job list leads with what needs doing next, and with
   the day written notice is due where the contract sets one.

Only the office has an account. A confirmation records who asked for the work. It does not approve a
price or change a contract, and the page says so above the button.

## How it holds up

- **An answer belongs to exact words.** Each request is a numbered version. Correcting one makes a new
  version that needs a new answer, and the old wording, answer and reason stay.
- **History only grows.** The app's database role can add events and can't change or delete them.
- **Companies are kept apart by the database.** Every query runs under Postgres row-level security, set
  per transaction. A query that forgets its company finds nothing. Tests try to cross from one company
  to another through every table and every office function.
- **Links are secrets.** 24 random bytes, stored only as a SHA-256 fingerprint. A new link retires the
  old one, and the phone that made a link can't answer it.
- **AI writes two fields and proves nothing.** It words the title and the description of the work. A
  draft is thrown away if it adds a number, a price or a claim that someone agreed, or drops an
  equipment tag, and the foreman's own words are used. Who asked and what they answered never pass
  through it.
- **It says what it doesn't do.** Nobody's identity is checked. The office sees the name typed, the time,
  the network address and the browser.

## Routes

| Route | Who it is for |
|---|---|
| `/`, `/how-it-works`, `/privacy` | Anyone |
| `/demo` | Anyone. The product's own screens, playing all three people. Nothing is saved |
| `/j/[token]` | A foreman: log an extra and send it |
| `/c/[token]` | A superintendent: confirm or dispute one extra |
| `/app` | An office: jobs, extras, change orders, billing, people, spreadsheet download |
| `/owner` | Whoever runs the site: companies and who has access |
| `/signin` | Sign-in by emailed link |
| `/api/health` | Whether production can reach its model and database: 200, or 503 naming what failed |

Next.js (App Router), React, TypeScript, Tailwind CSS v4, zod, Postgres and sign-in on Supabase, Groq for
drafts, Vercel. The server talks to the database; the browser never does.

## Run it

```bash
npm install
npm run dev        # the public site and the demo need no setup
npm test           # Vitest; database tests run the migrations on PGlite
npm run typecheck
npm run lint
npm run build
npm run eval       # live-model evals; needs GROQ_API_KEY
```

Without `GROQ_API_KEY` the change order is worded from the foreman's note alone. Sign-in and records need
the variables in [docs/operations.md](docs/operations.md).

CI runs the database tests on Postgres 17, including the ones that need two connections at once. The evals
grade live drafts: facts and equipment tags survive, nothing is invented, and instructions typed into a
note are ignored. A daily workflow asks production whether it can reach its model and database.

Pushes to `main` deploy to Vercel. Previews get no database, model key or sign-in.
