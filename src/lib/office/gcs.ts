import { asCompany } from "@/lib/db/scope";
import type { Db } from "@/lib/db/types";
import { addEvent } from "@/lib/office/events";
import { nameSchema } from "@/lib/office/names";
import { officeWrite, ok, refuse, type OfficeActor, type Result } from "@/lib/office/result";

export type Gc = { id: string; name: string };

export function listGcs(db: Db, actor: OfficeActor): Promise<Gc[]> {
  return asCompany(db, actor.companyId, (tx) =>
    tx.query<Gc>("select id, name from gcs where company_id = $1 order by lower(name)", [actor.companyId]),
  );
}

/** Returns the GC already on the list when only capitals or spaces differ. */
export function addGc(db: Db, actor: OfficeActor, input: string): Promise<Result<Gc>> {
  return officeWrite(db, actor, async (tx) => {
    const name = nameSchema.safeParse(input);
    if (!name.success) return refuse("invalid");
    const [added] = await tx.query<Gc>(
      `insert into gcs (company_id, name) values ($1, $2)
       on conflict (company_id, lower(name)) do nothing returning id, name`,
      [actor.companyId, name.data],
    );
    if (added) {
      await addEvent(tx, actor, { companyId: actor.companyId, kind: "gc_added", detail: { name: added.name } });
      return ok(added);
    }
    const [existing] = await tx.query<Gc>(
      "select id, name from gcs where company_id = $1 and lower(name) = lower($2)",
      [actor.companyId, name.data],
    );
    return existing ? ok(existing) : refuse("not_found");
  });
}
