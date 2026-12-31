import { createHash, randomBytes } from "node:crypto";

/** 192 random bits. Whoever holds the link gets in, so it cannot be guessed. */
export const newToken = () => randomBytes(24).toString("base64url");

/** What the database keeps. It cannot be turned back into the link. */
export const fingerprint = (token: string) => createHash("sha256").update(token).digest("hex");

export const isToken = (value: string) => /^[A-Za-z0-9_-]{32}$/.test(value);
