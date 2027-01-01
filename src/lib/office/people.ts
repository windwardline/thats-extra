import { z } from "zod";
import { asCompany, asOwner, isId } from "@/lib/db/scope";
import type { Db, Tx } from "@/lib/db/types";
import { addEvent } from "@/lib/office/events";
import { officeWrite, ok, refuse, type OfficeActor, type OwnerActor, type Result } from "@/lib/office/result";

export type OfficeUser = { id: string; email: string };

/** The one spelling an address is stored and looked up by, or null. */
export function normalizeEmail(input: string): string | null {
  const parsed = z.email().max(254).safeParse(input.trim().toLowerCase());
  return parsed.success ? parsed.data : null;
}

export async function inviteFromOwner(
  db: Db,
  actor: OwnerActor,
  companyId: string,
  email: string,
  ownerEmails: string[],
): Promise<Result<OfficeUser>> {
  if (!isId(companyId)) return refuse("not_found");
  return asOwner(db, async (tx) => {
    const found = await tx.query("select 1 from companies where id = $1", [companyId]);
    return found.length ? invite(tx, actor, companyId, email, ownerEmails) : refuse("not_found");
  });
}

export function inviteColleague(
  db: Db,
  actor: OfficeActor,
  email: string,
  ownerEmails: string[],
): Promise<Result<OfficeUser>> {
  return officeWrite(db, actor, (tx) => invite(tx, actor, actor.companyId, email, ownerEmails));
}

async function invite(
  tx: Tx,
  actor: OwnerActor | OfficeActor,
  companyId: string,
  input: string,
  ownerEmails: string[],
): Promise<Result<OfficeUser>> {
  const email = normalizeEmail(input);
  if (!email) return refuse("invalid");
  // The owner may not open a company's records, so may not join one either.
  if (ownerEmails.some((owner) => normalizeEmail(owner) === email)) return refuse("in_use");
  const [user] = await tx.query<OfficeUser>(
    `insert into office_users (company_id, email) values ($1, $2)
     on conflict (email) where removed_at is null do nothing
     returning id, email`,
    [companyId, email],
  );
  if (!user) {
    // Someone already in this company: the answer to an earlier try may have
    // been lost, so give it again. Anyone else's address stays refused.
    const [same] = await tx.query<OfficeUser>(
      "select id, email from office_users where company_id = $1 and email = $2 and removed_at is null",
      [companyId, email],
    );
    return same ? ok(same) : refuse("in_use");
  }
  await addEvent(tx, actor, { companyId, kind: "person_invited", detail: { email } });
  return ok(user);
}

export function removeColleague(db: Db, actor: OfficeActor, userId: string): Promise<Result<null>> {
  return officeWrite(db, actor, async (tx) => {
    // Locking everyone makes a second removal wait, then count again.
    const people = await tx.query<OfficeUser>(
      "select id, email from office_users where company_id = $1 and removed_at is null order by id for update",
      [actor.companyId],
    );
    if (!people.some((p) => p.id === actor.userId)) return refuse("removed");
    const user = people.find((p) => p.id === userId);
    if (!user) return refuse("not_found");
    if (people.length === 1) return refuse("last_user");
    await tx.query("update office_users set removed_at = now() where company_id = $1 and id = $2", [
      actor.companyId,
      userId,
    ]);
    await addEvent(tx, actor, {
      companyId: actor.companyId,
      kind: "person_removed",
      detail: { email: user.email },
    });
    return ok(null);
  });
}

/** The owner may remove anyone, the last person too, because the owner can add someone again. */
export async function removeFromOwner(
  db: Db,
  actor: OwnerActor,
  companyId: string,
  userId: string,
): Promise<Result<null>> {
  if (!isId(companyId) || !isId(userId)) return refuse("not_found");
  return asOwner(db, async (tx) => {
    const [user] = await tx.query<{ email: string }>(
      `update office_users set removed_at = now()
        where company_id = $1 and id = $2 and removed_at is null returning email`,
      [companyId, userId],
    );
    if (!user) return refuse("not_found");
    await addEvent(tx, actor, { companyId, kind: "person_removed", detail: { email: user.email } });
    return ok(null);
  });
}

export function listPeople(db: Db, actor: OfficeActor): Promise<OfficeUser[]> {
  return asCompany(db, actor.companyId, (tx) =>
    tx.query<OfficeUser>(
      "select id, email from office_users where company_id = $1 and removed_at is null order by email",
      [actor.companyId],
    ),
  );
}
