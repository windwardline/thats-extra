import { redirect } from "next/navigation";
import { authConfig, ownerEmails } from "@/lib/auth/config";
import { sessionEmail } from "@/lib/auth/supabase";
import { getDb } from "@/lib/db/client";
import { asSignIn } from "@/lib/db/scope";
import type { Db } from "@/lib/db/types";
import { normalizeEmail } from "@/lib/office/people";
import type { OfficeActor, OwnerActor } from "@/lib/office/result";

export type OfficeViewer = OfficeActor & { companyName: string; suspended: boolean };
export type Viewer = OwnerActor | OfficeViewer;

/** Who an address is today. Null for a stranger and for anyone removed. */
export async function resolveViewer(db: Db, address: string, owners: string[]): Promise<Viewer | null> {
  const email = normalizeEmail(address);
  if (!email) return null;
  if (owners.some((owner) => normalizeEmail(owner) === email)) return { kind: "owner", email };
  const [row] = await asSignIn(db, email, (tx) =>
    tx.query<Omit<OfficeViewer, "kind" | "email">>(
      `select u.id as "userId", c.id as "companyId", c.name as "companyName",
              c.suspended_at is not null as suspended
         from office_users u join companies c on c.id = u.company_id
        where u.email = $1 and u.removed_at is null`,
      [email],
    ),
  );
  return row ? { kind: "office", email, ...row } : null;
}

/**
 * The person making this request. The session only proves an address; what it
 * may do is read from our own tables every time, so a removal takes effect at
 * once. Throws when the database cannot answer.
 */
export async function currentViewer(): Promise<Viewer | null> {
  if (!authConfig()) return null;
  const email = await sessionEmail();
  return email ? resolveViewer(getDb(), email, ownerEmails()) : null;
}

export async function requireOwner(): Promise<OwnerActor> {
  const viewer = await currentViewer();
  if (!viewer) redirect("/signin");
  if (viewer.kind !== "owner") redirect("/app");
  return viewer;
}

export async function requireOffice(): Promise<OfficeViewer> {
  const viewer = await currentViewer();
  if (!viewer) redirect("/signin");
  if (viewer.kind !== "office") redirect("/owner");
  return viewer;
}
