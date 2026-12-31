# Operations

How the private side of the site is set up, watched and recovered. The public pages and the demo need none of
it: with no variables set, the site runs, `/signin` says it isn't working, and the demo answers from its sample.

## Variables

Set in Vercel for Production only. Previews get no database.

| Variable | Holds |
|---|---|
| `DATABASE_URL` | The `app_server` role through the shared pooler, port 6543 |
| `DATABASE_CA_CERT` | Supabase's root certificate. The app refuses a remote database without it |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | Project address and publishable key. Keep the key private: it can ask Supabase for sign-in emails without passing the limits below. The app never sends it to a browser |
| `SUPABASE_SECRET_KEY` | Creates sign-in users. It can read no table, but it can make a sign-in link for any address, the owner's included. If it leaks, replace it at once |
| `OWNER_EMAILS` | Who may open `/owner`, separated by commas |
| `GROQ_API_KEY` | The demo's live drafts |

Redeploy after changing one.

## Setup order

1. Create the Supabase project.
2. Apply `supabase/migrations`. The migration makes `app_server` without a login.
3. Run `scripts/ops/set-app-role.mjs`. It gives `app_server` a login, turns the Data API off, checks the login
   and sets every variable above except `GROQ_API_KEY`. It prints no secret.
4. Run `scripts/ops/set-auth-config.mjs`. It turns public sign-up off, sets links to expire after 900 seconds,
   and sets the site address, the mail sender and the email. It shows each change and asks first. The link in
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

The daily limits are silent on screen, because saying more would show which addresses have access. Each logs a
line that starts `sign-in:`.

## Rotating a key

Save the new value first, move the app to it, check a sign-in, then delete the old one. Changing the
`app_server` password breaks the site until `DATABASE_URL` is updated and deployed.

## Backup and restore

Supabase keeps daily backups for 7 days. Up to a day of records can be lost. Backups do not hold role
passwords, so set the `app_server` password again after a restore.

No restore has been tested yet. Record the date and result here when one is.

## Watching

`production-health.yml` asks `/api/health` once a day and fails, naming the part, when the model or the
database does not answer.
