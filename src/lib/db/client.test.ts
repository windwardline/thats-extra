import { createServer, type Server } from "node:net";
import { inspect } from "node:util";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb, poolConfig } from "@/lib/db/client";

// A stand-in Postgres that signs anyone in, then answers each query as told.
const message = (type: string, body: Buffer) => {
  const length = Buffer.alloc(4);
  length.writeInt32BE(body.length + 4);
  return Buffer.concat([Buffer.from(type), length, body]);
};
const READY = message("Z", Buffer.from("I"));
const done = (tag: string) => Buffer.concat([message("C", Buffer.from(`${tag}\0`)), READY]);

let server: Server;
let logged: ReturnType<typeof vi.spyOn>;
async function serve(answer: (sql: string) => string | null) {
  server = createServer((socket) => {
    socket.on("error", () => {});
    socket.once("data", () => {
      socket.write(Buffer.concat([message("R", Buffer.alloc(4)), READY]));
      socket.on("data", (data: Buffer) => {
        if (data[0] !== "Q".charCodeAt(0)) return;
        const tag = answer(data.subarray(5, -1).toString());
        if (tag) socket.write(done(tag));
        else socket.destroy();
      });
    });
  });
  await new Promise<void>((listening) => server.listen(0, "127.0.0.1", listening));
  const { port } = server.address() as { port: number };
  vi.stubEnv("DATABASE_URL", `postgres://u@127.0.0.1:${port}/x`);
}
beforeEach(() => {
  logged = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  logged.mockRestore();
  vi.unstubAllEnvs();
  server?.close();
});

describe("a transaction", () => {
  // Without a listener on the connection, Node ends the whole process. Vitest
  // reports that as an unhandled error and fails the run.
  it("fails plainly when the connection drops during a query", async () => {
    await serve((sql) => (sql === "begin" ? "BEGIN" : null));
    await expect(getDb().transaction((tx) => tx.query("select 1"))).rejects.toThrow();
  });

  it("fails plainly when the connection drops between queries", async () => {
    await serve((sql) => (sql === "begin" ? "BEGIN" : null));
    const work = getDb().transaction(async (tx) => {
      await tx.query("select 1").catch(() => {});
      await new Promise((later) => setTimeout(later, 50));
      return tx.query("select 2");
    });
    await expect(work).rejects.toThrow();
  });

  it("does not report a save that Postgres rolled back", async () => {
    await serve((sql) => (sql === "commit" ? "ROLLBACK" : sql.toUpperCase()));
    await expect(getDb().transaction(async () => "saved")).rejects.toThrow("rolled back");
  });
});

describe("the database address", () => {
  it("never appears in an error", () => {
    vi.stubEnv("DATABASE_URL", "postgres://u:hunter2@bad host:x/y");
    let problem: unknown;
    try {
      getDb();
    } catch (err) {
      problem = err;
    }
    expect(problem).toBeInstanceOf(Error);
    expect(inspect(problem)).not.toContain("hunter2");
  });

  it("cannot turn certificate checks off", () => {
    vi.stubEnv("DATABASE_CA_CERT", "a certificate");
    for (const option of ["ssl=0", "sslmode=disable", "sslmode=no-verify&uselibpqcompat=true"]) {
      const config = poolConfig(`postgres://u:p@db.example.com:6543/postgres?${option}`);
      expect(config.ssl, option).toEqual({ ca: "a certificate", rejectUnauthorized: true });
      expect(config.connectionString, option).toBe("postgres://u:p@db.example.com:6543/postgres");
    }
  });
});
