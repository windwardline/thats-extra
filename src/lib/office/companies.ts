import { asOwner, isId } from "@/lib/db/scope";
import type { Db } from "@/lib/db/types";
import { addEvent } from "@/lib/office/events";
import type { OfficeUser } from "@/lib/office/people";
import { nameSchema } from "@/lib/office/names";
import { ok, refuse, type OwnerActor, type Result } from "@/lib/office/result";

export type Company = { id: string; name: string; suspended: boolean; officeUsers: OfficeUser[] };

/** The actor is here so that only a signed-in owner can be passed. */
export function listCompanies(db: Db, actor: OwnerActor): Promise<Company[]> {
  void actor;
  return asOwner(db, (tx) =>
    tx.query<Company>(
      `select c.id, c.name, c.suspended_at is not null as suspended,
              coalesce(json_agg(json_build_object('id', u.id, 'email', u.email) order by u.email)
                         filter (where u.id is not null), '[]') as "officeUsers"
         from companies c
         left join office_users u on u.company_id = c.id and u.removed_at is null
        group by c.id
        order by lower(c.name), c.id`,
    ),
  );
}

/**
 * The caller makes the id, so a double tap or a retry creates one company. A
 * retry with another name is refused, not reported as saved.
 */
export async function createCompany(
  db: Db,
  actor: OwnerActor,
  input: { id: string; name: string },
): Promise<Result<{ id: string }>> {
  const name = nameSchema.safeParse(input.name);
  if (!name.success || !isId(input.id)) return refuse("invalid");
  return asOwner(db, async (tx) => {
    const added = await tx.query(
      "insert into companies (id, name) values ($1, $2) on conflict (id) do nothing returning id",
      [input.id, name.data],
    );
    if (added.length) {
      await addEvent(tx, actor, { companyId: input.id, kind: "company_added", detail: { name: name.data } });
      return ok({ id: input.id });
    }
    const same = await tx.query("select 1 from companies where id = $1 and name = $2", [input.id, name.data]);
    return same.length ? ok({ id: input.id }) : refuse("already_added");
  });
}

/** `seen` is the name the page showed. Answers already given keep the name they were given to. */
export async function renameCompany(
  db: Db,
  actor: OwnerActor,
  companyId: string,
  seen: string,
  input: string,
): Promise<Result<null>> {
  const name = nameSchema.safeParse(input);
  if (!name.success) return refuse("invalid");
  if (!isId(companyId)) return refuse("not_found");
  return asOwner(db, async (tx) => {
    const [company] = await tx.query<{ name: string }>(
      "select name from companies where id = $1 for no key update",
      [companyId],
    );
    if (!company) return refuse("not_found");
    if (company.name === name.data) return ok(null);
    if (company.name !== seen) return refuse("changed");
    await tx.query("update companies set name = $2 where id = $1", [companyId, name.data]);
    await addEvent(tx, actor, { companyId, kind: "company_renamed", detail: { from: company.name, to: name.data } });
    return ok(null);
  });
}

export async function setSuspended(
  db: Db,
  actor: OwnerActor,
  companyId: string,
  suspended: boolean,
): Promise<Result<null>> {
  if (!isId(companyId)) return refuse("not_found");
  return asOwner(db, async (tx) => {
    const [company] = await tx.query<{ suspended: boolean }>(
      "select suspended_at is not null as suspended from companies where id = $1 for update",
      [companyId],
    );
    if (!company) return refuse("not_found");
    if (company.suspended !== suspended) {
      await tx.query("update companies set suspended_at = case when $2 then now() end where id = $1", [
        companyId,
        suspended,
      ]);
      await addEvent(tx, actor, { companyId, kind: suspended ? "company_suspended" : "company_restored" });
    }
    return ok(null);
  });
}
