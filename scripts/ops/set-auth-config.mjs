// Sets sign-in: no public sign-up, 15-minute links, the mail sender and the email.
// Safe to run again. Run it after any change to the email below.
//
//   wl-secret supabase-access-token=SUPABASE_ACCESS_TOKEN resend-api-key=RESEND_API_KEY -- node scripts/ops/set-auth-config.mjs <project id>
import { pathToFileURL } from "node:url";
import { call, confirm, main, openProject } from "./lib.mjs";

const RESEND = "https://api.resend.com";
const MAIL_ENTRY = "resend-thats-extra-smtp";
const MAIL_DOMAIN = "windwardline.com";

// The house sign-in email. The link carries a token hash after the #, for our
// own confirm page: Supabase's own link would be spent by a mail scanner.
const EMAIL = `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="color-scheme:light;background-color:#ffffff">
  <tr><td style="font-family:system-ui,sans-serif;line-height:1.5;color:#111111">
    <h2 style="margin:0 0 12px;color:#111111">Sign in to That&#39;s Extra</h2>
    <p style="color:#111111">Click the button below to sign in. This link expires in 15 minutes.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
      <td bgcolor="#f5a524" style="border-radius:8px"><a href="{{ .SiteURL }}/signin/confirm#{{ .TokenHash }}" style="display:inline-block;background-color:#f5a524;color:#0b0e13;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:600">Sign in</a></td>
    </tr></table>
    <p style="color:#555555;font-size:13px">If you didn&#39;t request this, you can ignore it.</p>
  </td></tr>
</table>`.trim();

const SITE = "https://thats-extra.windwardline.com";

// Gmail groups emails with one subject and folds repeated text, which hid the
// button. Each subject ends in the reference sendLink puts on its return address.
// Never use the token or its hash here: four characters give most of the code away.
const REF_AT = `${SITE}/?ref=`.length;
const SUBJECT = `Your That's Extra sign-in link{{ if eq (len .RedirectTo) ${REF_AT + 4} }} ({{ slice .RedirectTo ${REF_AT} }}){{ end }}`;

/** Always the whole mail block: Supabase clears the parts a change leaves out. */
export function authSettings(mailKey) {
  return {
    disable_signup: true,
    external_email_enabled: true,
    external_anonymous_users_enabled: false,
    external_phone_enabled: false,
    // The same address as SITE_URL in src/lib/site.ts. A test compares them.
    site_url: SITE,
    uri_allow_list: "",
    mailer_otp_exp: 900,
    smtp_host: "smtp.resend.com",
    smtp_port: "465",
    smtp_user: "resend",
    smtp_pass: mailKey,
    smtp_admin_email: `login@${MAIL_DOMAIN}`,
    smtp_sender_name: "That's Extra",
    // The app has its own limits. Supabase's minute-long wait would drop a
    // second request that the page has just said was sent.
    smtp_max_frequency: 5,
    rate_limit_email_sent: 30,
    mailer_subjects_magic_link: SUBJECT,
    mailer_templates_magic_link_content: EMAIL,
  };
}

async function mailKey(deps) {
  const stored = deps.keychain.read(MAIL_ENTRY);
  if (stored) return stored;
  const resend = (method, path, body) => call(deps, deps.env.RESEND_API_KEY, method, RESEND + path, body);
  const domain = (await resend("GET", "/domains")).data.find((d) => d.name === MAIL_DOMAIN);
  if (domain?.status !== "verified") throw new Error(`Resend cannot send from ${MAIL_DOMAIN} yet.`);
  const made = await resend("POST", "/api-keys", { name: MAIL_ENTRY, permission: "sending_access", domain_id: domain.id });
  deps.keychain.write(MAIL_ENTRY, made.token);
  deps.log("Made a Resend key that can only send, and saved it to the Keychain.");
  return made.token;
}

export async function setAuthConfig(ref, deps) {
  const api = await openProject(ref, deps);
  // Never the email's text or anything secret: only what is about to change.
  const shown = Object.keys(authSettings("")).filter((k) => k !== "smtp_pass" && !k.includes("template"));
  const current = await api("GET", "/config/auth");
  deps.log("Now, and after:");
  for (const name of shown) deps.log(`  ${name}: ${JSON.stringify(current[name] ?? null)} -> ${JSON.stringify(authSettings("")[name])}`);
  await confirm(deps, "Make these changes, with a new sending-only Resend key if there is none?");

  const wanted = authSettings(await mailKey(deps));
  await api("PATCH", "/config/auth", wanted);

  // Supabase can answer with the old settings for a few seconds.
  let wrong = [];
  for (let tries = 0; tries < 4; tries++) {
    const now = await api("GET", "/config/auth");
    wrong = Object.keys(wanted).filter((k) => k !== "smtp_pass" && (now[k] ?? "") !== wanted[k]);
    if (!wrong.length) break;
    await deps.wait(5_000);
  }
  if (wrong.length) throw new Error(`Supabase did not keep: ${wrong.join(", ")}.`);
  deps.log("\nDone. Wait 5 minutes before the first sign-in: Supabase keeps the old email that long.");
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main(setAuthConfig);
