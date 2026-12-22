import fs from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { setLogSink, type LogRecord } from "@/lib/log";
import { withRequestLog } from "@/lib/request-log";
import { handlers, routeFiles } from "../support/route-source";

let records: LogRecord[] = [];
const capture = () => {
  records = [];
  setLogSink((r) => records.push(r));
};
afterEach(() => setLogSink(null));
const req = (path = "/api/orders/VV-1/invoice?t=SECRET-TOKEN") => new Request(`http://localhost${path}`, { method: "POST", headers: { "x-request-id": "id-1", cookie: "vv_admin=SECRET-COOKIE" } });

describe("request.completed log line", () => {
  it("logs the status and duration with the request id, and returns the same response", async () => {
    capture();
    const res = new Response("SECRET-BODY", { status: 409 });
    const ctx = { params: Promise.resolve({ id: "1" }) };
    const seen: unknown[] = [];
    const r = req();
    const out = await withRequestLog(async (...args: [Request, typeof ctx]) => {
      seen.push(...args);
      await new Promise((ok) => setTimeout(ok, 20));
      return res;
    })(r, ctx);
    expect(out).toBe(res);
    expect(seen).toEqual([r, ctx]);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ level: "info", event: "request.completed", requestId: "id-1", method: "POST", path: "/api/orders/VV-1/invoice", statusCode: 409 });
    expect(records[0].durationMs).toBeGreaterThanOrEqual(15);
    expect(JSON.stringify(records)).not.toContain("SECRET");
  });

  it("logs a thrown error as 500 without its message, and rethrows it", async () => {
    capture();
    const boom = new Error("SECRET customer detail");
    await expect(withRequestLog(async (_r: Request): Promise<Response> => { throw boom; })(req())).rejects.toBe(boom);
    expect(records[0]).toMatchObject({ level: "warn", statusCode: 500 });
    expect(JSON.stringify(records)).not.toContain("SECRET");
  });

  it("does not trust an id on the upload route, which the proxy does not cover", async () => {
    capture();
    await withRequestLog(async (_r: Request) => new Response())(req("/api/admin/media"));
    expect(records[0].requestId).toBeUndefined();
  });

  it("wraps every API handler except the uptime probe", () => {
    const files = routeFiles("src/app/api").filter((f) => f !== "src/app/api/health/route.ts");
    expect(files.length).toBeGreaterThanOrEqual(80);
    for (const f of files) {
      const hs = handlers(fs.readFileSync(f, "utf8"));
      expect(hs.length, f).toBeGreaterThan(0);
      for (const h of hs) expect(h.body, `${f} ${h.method}`).toMatch(new RegExp(`^export const ${h.method} = withRequestLog\\(async function ${h.method}\\(`));
    }
  });
});
