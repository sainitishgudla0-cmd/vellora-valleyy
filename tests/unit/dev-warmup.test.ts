import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { warmUpDevServer } from "../../src/lib/env/dev-warmup";

const noSleep = async () => {};

describe("warmUpDevServer", () => {
  it("waits until the server answers, then requests the home page once", async () => {
    const calls: string[] = [];
    let n = 0;
    const fetch = async (u: string) => {
      calls.push(u);
      if (++n < 3) throw new Error("ECONNREFUSED");
      return { status: 200 };
    };
    expect(await warmUpDevServer("http://localhost:3000", { fetch, sleep: noSleep })).toEqual({ ok: true, status: 200, attempts: 3 });
    expect(calls.every((u) => u === "http://localhost:3000/")).toBe(true);
  });

  it("reports a 5xx instead of hiding it", async () => {
    const r = await warmUpDevServer("http://x", { fetch: async () => ({ status: 500 }), sleep: noSleep });
    expect(r).toEqual({ ok: false, reason: "GET / answered HTTP 500", attempts: 1 });
  });

  it("gives up after the attempt budget", async () => {
    const r = await warmUpDevServer("http://x", { fetch: async () => Promise.reject(new Error("down")), sleep: noSleep }, { attempts: 4 });
    expect(r).toEqual({ ok: false, reason: "server did not answer", attempts: 4 });
  });

  it("dev:local starts the warm-up with the dev server (regression: Turbopack HMR reload loop)", () => {
    const src = fs.readFileSync(path.join(__dirname, "../../scripts/dev-db.ts"), "utf8");
    const start = src.slice(src.indexOf('"dev", "-p"'));
    expect(start).toContain("warmUpDevServer(");
  });
});
