import { takeLimit } from "@/lib/db/limits";
import type { Db } from "@/lib/db/types";

const DAY = 24 * 60 * 60;
const COMPANY = { bucket: "draft-company", max: 10, windowSeconds: DAY };
const VISITOR = { bucket: "draft-visitor", max: 5, windowSeconds: DAY };
// The Groq key allows 100 a day across every app that shares it. The demo has
// its own share, so a busy day there leaves drafts for the offices.
const DEMO = { bucket: "draft-demo", max: 25, windowSeconds: DAY };
const OFFICES = { bucket: "draft-offices", max: 25, windowSeconds: DAY };

export const officeMayDraft = async (db: Db, companyId: string, now: Date) =>
  (await takeLimit(db, COMPANY, companyId, now)) && (await takeLimit(db, OFFICES, "all", now));

export const visitorMayDraft = async (db: Db, ip: string, now: Date) =>
  (await takeLimit(db, VISITOR, ip, now)) && (await takeLimit(db, DEMO, "all", now));
