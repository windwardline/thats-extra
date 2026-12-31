const DAY_MS = 24 * 60 * 60 * 1_000;

/**
 * Limits how often visitors to the public demo may call the paid model. A
 * refused visitor still gets the sample package. Counts live in memory, so
 * each server instance keeps its own: this bounds abuse, and a platform
 * firewall rule is what would make the limit global.
 */
export function createLiveLimiter(
  limits: { perClient: number; windowMs: number; perDay: number },
): (client: string, now: number) => boolean {
  // Only allowed calls are recorded, so memory is bounded by perDay.
  let calls: { client: string; at: number }[] = [];
  return (client, now) => {
    calls = calls.filter((c) => now - c.at < DAY_MS);
    if (calls.length >= limits.perDay) return false;
    const recent = calls.filter((c) => c.client === client && now - c.at < limits.windowMs);
    if (recent.length >= limits.perClient) return false;
    calls.push({ client, at: now });
    return true;
  };
}
