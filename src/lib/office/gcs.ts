import { asCompany, isId } from "@/lib/db/scope";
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

/**
 * Corrects a name everywhere the GC appears. `seen` is the name the page showed.
 * Each of their jobs gets a line in its history.
 */
export function renameGc(db: Db, actor: OfficeActor, id: string, seen: string, input: string): Promise<Result<Gc>> {
  return officeWrite(db, actor, async (tx) => {
    const name = nameSchema.safeParse(input);
    if (!name.success) return refuse("invalid");
    if (!isId(id)) return refuse("not_found");
    // "no key" lets a job for this GC be saved meanwhile. A full lock could deadlock with one.
    const [gc] = await tx.query<Gc>("select id, name from gcs where company_id = $1 and id = $2 for no key update", [
      actor.companyId,
      id,
    ]);
    if (!gc) return refuse("not_found");
    if (gc.name === name.data) return ok(gc);
    if (gc.name !== seen) return refuse("changed");
    const taken = await tx.query("select 1 from gcs where company_id = $1 and lower(name) = lower($2) and id <> $3", [
      actor.companyId,
      name.data,
      id,
    ]);
    if (taken.length) return refuse("in_use");
    await tx.query("update gcs set name = $3 where company_id = $1 and id = $2", [actor.companyId, id, name.data]);
    // The lock waits for a job being moved to another GC, then leaves it out.
    const jobs = await tx.query<{ id: string }>(
      "select id from jobs where company_id = $1 and gc_id = $2 order by id for key share",
      [actor.companyId, id],
    );
    const event = { companyId: actor.companyId, kind: "gc_renamed" as const, detail: { from: gc.name, to: name.data } };
    for (const job of jobs) await addEvent(tx, actor, { ...event, jobId: job.id });
    if (!jobs.length) await addEvent(tx, actor, event);
    return ok({ id, name: name.data });
  });
}
