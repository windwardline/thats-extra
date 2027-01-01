# Operations

How the private side of the site is set up, watched and recovered. The public pages and the demo need none of
it: with no variables set, the site runs, `/signin` says it isn't working, and the demo words its change order from the note alone.

## Variables

Set in Vercel for Production only. Previews get no database.

| Variable | Holds |
|---|---|
| `DATABASE_URL` | The `app_server` role through the shared pooler, port 6543 |
| `DATABASE_CA_CERT` | Supabase's root certificate. The app refuses a remote database without it |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | Project address and publishable key. Keep the key private: it can ask Supabase for sign-in emails without passing the limits below. The app never sends it to a browser |
| `SUPABASE_SECRET_KEY` | Creates sign-in users. It can read no table, but it can make a sign-in link for any address, the owner's included. If it leaks, replace it at once |
| `OWNER_EMAILS` | Who may open `/owner`, separated by commas |
| `GROQ_API_KEY` | Change order wording, for offices and the demo |

Redeploy after changing one.

## Setup order

1. Create the Supabase project.
2. Apply `supabase/migrations`. The migration makes `app_server` without a login.
3. Run `scripts/ops/set-app-role.mjs`. It gives `app_server` a login, turns the Data API off, checks the login
   and sets every variable above except `GROQ_API_KEY`. It prints no secret.
4. Run `scripts/ops/set-auth-config.mjs`. It turns public sign-up off, refuses leaked passwords, sets links to expire
   after 900 seconds, and sets the site address, the mail sender and the email. It shows each change and asks first. The link in
   the email is `{SiteURL}/signin/confirm#{token hash}`. Wait 5 minutes before the first sign-in.
5. Deploy, then check that `/api/health` answers 200 with `"database": "ok"`.

## Sign-in limits

| Limit | Value |
|---|---|
| Requests per visitor | 10 in 15 minutes |
| Requests per visitor for one address | 3 in 15 minutes |
| Emails one visitor can cause | 10 a day |
| Emails to one address | 15 a day |
| Emails from the app | 30 a day |

Someone asking from two or more networks can use up an address's day. Anyone already signed in stays signed in.
The daily limits are silent on screen, because saying more would show which addresses have access. Each logs a
line that starts `sign-in:`.

## Who has access

Anyone in an office can add or remove the others, except the last person. The owner can remove anyone from
`/owner`, the last person too. A removal takes effect on the next page or button: the session may live on, but it
opens nothing. A crew link is not tied to a person, so replace it if the one who left had it.

## Links and drafts

| Limit | Value |
|---|---|
| Drafts for one company | 10 a day |
| Drafts for all offices | 25 a day |
| Demo drafts for one visitor | 5 a day |
| Demo drafts for everyone | 25 a day |
| Extras and new links on one crew link | 60 an hour |
| Answers from one visitor on confirmation links | 60 an hour |

Over a draft limit, the wording comes from the foreman's note. The Groq key is shared with other apps and
allows 100 requests a day in all.

A crew link works until the office replaces it or closes the job. Replace it when a foreman leaves or a phone is
lost. A confirmation link lasts 30 days. We store no link, only its fingerprint, so a lost one can't be looked up:
make a new one, which retires the old. The database reads a link in its own scope, `link`, which shows the one row
with that fingerprint (`app.holds_link`). A trigger, `confirmations_keep_answer`, refuses any change to what a page
showed or to an answer once it is given.

## Rotating a key

Save the new value first, move the app to it, check a sign-in, then delete the old one. Changing the
`app_server` password breaks the site until `DATABASE_URL` is updated and deployed.

## Backup and restore

Supabase keeps daily backups for 7 days. Up to a day of records can be lost. Backups do not hold role
passwords, so set the `app_server` password again after a restore.

To restore a `pg_dump` into an empty database:

1. Create the roles first: `anon`, `authenticated`, `service_role` where Supabase has not, and `app_server` with
   its two timeouts, as the top of the foundation migration does. Without `app_server` the restore stops.
2. Load the dump.
3. Run `scripts/ops/set-app-role.mjs` for a new password, redeploy, and check `/api/health`.

Tested 2026-12-31 on throwaway local databases, with sample records for two companies. Every row came back. The
columns, constraints, indexes, policies, triggers, functions and rights matched production. One company could not
read the other's extras, a recorded answer could not be changed, and history could not be deleted. Supabase's own
restore button has not been tried: it needs a live project to overwrite or a paid one to restore into.

## Watching

`production-health.yml` asks `/api/health` once a day and fails, naming the part, when the model or the
database does not answer.
