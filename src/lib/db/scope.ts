import { z } from "zod";
import type { Db, Tx } from "@/lib/db/types";

/**
 * Every use of company records goes through one of these. The scope is set for
 * one transaction, and the database's own rules read it
 * (supabase/migrations). A query that forgets its company finds nothing.
 */
export async function asCompany<T>(db: Db, companyId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if (!isId(companyId)) throw new Error("not a company id");
  return scoped(db, "company", companyId, fn);
}

/** Companies and their office users. Never GCs, jobs or history. */
export const asOwner = <T>(db: Db, fn: (tx: Tx) => Promise<T>) => scoped(db, "owner", "", fn);

/** Reads who an address belongs to, before there is a company to name. */
export const asSignIn = <T>(db: Db, fn: (tx: Tx) => Promise<T>) => scoped(db, "signin", "", fn);

export const isId = (value: string) => z.uuid().safeParse(value).success;

function scoped<T>(db: Db, scope: string, companyId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    // The last argument makes each setting end with the transaction.
    await tx.query("select set_config('app.scope', $1, true), set_config('app.company_id', $2, true)", [
      scope,
      companyId,
    ]);
    return fn(tx);
  });
}
