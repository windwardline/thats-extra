/**
 * Logs what failed by its code. Messages stay out: a provider or driver may
 * put an address or a host name in one.
 */
export function logFailure(what: string, err: unknown): void {
  const { code, name, status } = (err ?? {}) as { code?: unknown; name?: unknown; status?: unknown };
  console.error(`${what}: ${String(code ?? status ?? name ?? "unknown")}`);
}
