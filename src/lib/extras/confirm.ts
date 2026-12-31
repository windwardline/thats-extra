import { asCompany, asLink } from "@/lib/db/scope";
import type { Db, Tx } from "@/lib/db/types";
import { lockExtra, reasonSchema, type Shown } from "@/lib/extras/extras";
import { fingerprint, isToken } from "@/lib/extras/links";
import { addEvent } from "@/lib/office/events";
import { nameSchema } from "@/lib/office/names";
import { ok, refuse, type Result } from "@/lib/office/result";

export type Answer = "confirmed" | "disputed";
export type Receipt = { answer: Answer; name: string; at: Date; reason: string | null };
export type ConfirmationView =
  | { state: "open"; shown: Shown; jobId: string }
  | { state: "answered"; shown: Shown; receipt: Receipt }
  | { state: "expired" | "replaced" | "missing" };

type Row = {
  id: string;
  companyId: string;
  extraId: string;
  version: number;
  shown: Shown;
  expiresAt: Date;
  revokedAt: Date | null;
  openedAt: Date | null;
  answer: Answer | null;
  answeredAt: Date | null;
  answeredName: string | null;
  reason: string | null;
};
const ROW = `select id, company_id as "companyId", extra_id as "extraId", version, shown, expires_at as "expiresAt",
                    revoked_at as "revokedAt", opened_at as "openedAt", answer, answered_at as "answeredAt",
                    answered_name as "answeredName", reason
               from confirmations`;

const held = async (db: Db, token: string): Promise<Row | undefined> =>
  isToken(token) ? (await asLink(db, fingerprint(token), (tx) => tx.query<Row>(`${ROW} where token_hash = $1`, [fingerprint(token)])))[0] : undefined;

function stateOf(row: Row, now: Date): "answered" | "expired" | "replaced" | "open" {
  if (row.expiresAt <= now) return "expired";
  // An answer stays readable even after the office has sent a newer version.
  if (row.answer) return "answered";
  return row.revokedAt ? "replaced" : "open";
}

const receiptOf = (row: Row): Receipt => ({
  answer: row.answer!,
  name: row.answeredName!,
  at: row.answeredAt!,
  reason: row.reason,
});

export async function viewConfirmation(db: Db, token: string, now: Date): Promise<ConfirmationView> {
  const row = await held(db, token);
  if (!row) return { state: "missing" };
  const state = stateOf(row, now);
  if (state === "answered") return { state, shown: row.shown, receipt: receiptOf(row) };
  if (state !== "open") return { state };
  const jobId = await asCompany(db, row.companyId, async (tx) => {
    const [extra] = await tx.query<{ jobId: string }>(
      `select job_id as "jobId" from extras where company_id = $1 and id = $2`,
      [row.companyId, row.extraId],
    );
    return extra.jobId;
  });
  return { state, shown: row.shown, jobId };
}

/** Locks the extra, then the link: the same order as everything that replaces one. */
async function lockLink(tx: Tx, row: Row) {
  const extra = (await lockExtra(tx, row.companyId, row.extraId))!;
  const [link] = await tx.query<Row>(`${ROW} where company_id = $1 and id = $2 for update`, [row.companyId, row.id]);
  return { extra, link };
}

/**
 * Notes the first time a person's browser showed the page. The page calls this
 * itself, because message apps fetch a link to draw its preview.
 */
export async function markOpened(db: Db, token: string, now: Date): Promise<void> {
  const row = await held(db, token);
  if (!row || row.openedAt || stateOf(row, now) !== "open") return;
  await asCompany(db, row.companyId, async (tx) => {
    const { extra, link } = await lockLink(tx, row);
    if (link.openedAt || stateOf(link, now) !== "open") return;
    await tx.query("update confirmations set opened_at = $3 where company_id = $1 and id = $2", [row.companyId, row.id, now]);
    // Nobody has given a name yet, so the history names the link.
    await addEvent(
      tx,
      { kind: "gc", name: "Confirmation link", companyId: row.companyId },
      { companyId: row.companyId, jobId: extra.jobId, extraId: extra.id, kind: "link_opened" },
    );
  });
}

export type AnswerInput = { answer: Answer; name: string; reason: string; ip: string; browser: string };

/** Records one answer. A second try gets the first answer back, unchanged. */
export async function answerConfirmation(
  db: Db,
  token: string,
  input: AnswerInput,
  now: Date,
): Promise<Result<Receipt>> {
  const name = nameSchema.safeParse(input.name);
  const reason = reasonSchema.safeParse(input.reason);
  const disputed = input.answer === "disputed";
  if (!name.success || (disputed && !reason.success)) return refuse("invalid");
  if (!disputed && input.answer !== "confirmed") return refuse("invalid");
  const row = await held(db, token);
  if (!row) return refuse("not_found");
  return asCompany(db, row.companyId, async (tx) => {
    const { extra, link } = await lockLink(tx, row);
    const state = stateOf(link, now);
    if (state === "answered") return ok(receiptOf(link));
    if (state !== "open") return refuse("not_found");
    const why = disputed ? reason.data! : null;
    await tx.query(
      `update confirmations set answer = $3, answered_at = $4, answered_name = $5, reason = $6, ip = $7, browser = $8,
              opened_at = coalesce(opened_at, $4)
        where company_id = $1 and id = $2`,
      [row.companyId, row.id, input.answer, now, name.data, why, input.ip.slice(0, 64), input.browser.slice(0, 400)],
    );
    await tx.query("update extras set status = $3 where company_id = $1 and id = $2", [row.companyId, extra.id, input.answer]);
    await addEvent(
      tx,
      { kind: "gc", name: name.data, companyId: row.companyId },
      {
        companyId: row.companyId,
        jobId: extra.jobId,
        extraId: extra.id,
        kind: "extra_answered",
        detail: { answer: input.answer, version: link.version, ...(why ? { reason: why } : {}) },
      },
    );
    return ok({ answer: input.answer, name: name.data, at: now, reason: why });
  });
}
