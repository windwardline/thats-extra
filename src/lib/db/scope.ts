import { z } from "zod";
import type { Db, Tx } from "@/lib/db/types";

/**
 * Every use of company records goes through one of these. The scope is set for
 * one transaction, and the database's own rules read it
 * (supabase/migrations). A query that forgets its company finds nothing.
 */
export async function asCompany<T>(db: Db, companyId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if (!isId(companyId)) throw new Error("not a company id");
  return scoped(db, { scope: "company", companyId }, fn);
}

/** Companies and their office users. Never GCs, jobs or history. */
export const asOwner = <T>(db: Db, fn: (tx: Tx) => Promise<T>) => scoped(db, { scope: "owner" }, fn);

/** Reads one address and its company, before there is a company to name. */
export const asSignIn = <T>(db: Db, email: string, fn: (tx: Tx) => Promise<T>) =>
  scoped(db, { scope: "signin", email }, fn);

/** Reads the one link someone holds, before there is a company to name. */
export const asLink = <T>(db: Db, linkHash: string, fn: (tx: Tx) => Promise<T>) =>
  scoped(db, { scope: "link", linkHash }, fn);

export const isId = (value: string) => z.uuid().safeParse(value).success;

type Scope = { scope: "company" | "owner" | "signin" | "link"; companyId?: string; email?: string; linkHash?: string };

function scoped<T>(
  db: Db,
  { scope, companyId = "", email = "", linkHash = "" }: Scope,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    // The last argument makes each setting end with the transaction.
    await tx.query(
      `select set_config('app.scope', $1, true), set_config('app.company_id', $2, true),
              set_config('app.email', $3, true), set_config('app.link_hash', $4, true)`,
      [scope, companyId, email, linkHash],
    );
    return fn(tx);
  });
}
