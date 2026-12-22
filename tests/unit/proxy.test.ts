import { NextRequest } from "next/server";
import { afterEach, describe, expect, it } from "vitest";
import { setLogSink, type LogRecord } from "@/lib/log";
import { config, proxy } from "@/proxy";

const records: LogRecord[] = [];
afterEach(() => setLogSink(null));
const call = (headers: Record<string, string> = {}) => {
  records.length = 0;
  setLogSink((r) => records.push(r));
  return proxy(new NextRequest("http://localhost/api/orders/VV-1/invoice?t=SECRET-TOKEN", { headers: { cookie: "vv_admin=SECRET-COOKIE", ...headers } }));
};

describe("API request log and request id", () => {
  it("gives the caller, the route and the log line the same fresh id", () => {
    const res = call();
    const id = res.headers.get("x-request-id");
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.headers.get("x-middleware-request-x-request-id")).toBe(id); // how Next hands the header to the route
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ event: "request.received", requestId: id, method: "GET", path: "/api/orders/VV-1/invoice" });
    expect(call().headers.get("x-request-id")).not.toBe(id);
  });

  it("replaces a client-supplied id and logs no query string or header", () => {
    const res = call({ "x-request-id": "forged" });
    expect(res.headers.get("x-request-id")).not.toBe("forged");
    expect(res.headers.get("x-middleware-request-x-request-id")).not.toBe("forged");
    expect(JSON.stringify(records)).not.toMatch(/SECRET|forged/);
  });

  it("covers the API except the uptime probe and the multipart upload", () => {
    const re = new RegExp(`^${config.matcher[0]}$`);
    for (const p of ["/api/orders", "/api/payments/razorpay/webhook", "/api/admin/media/video", "/api/products/health"]) expect(re.test(p), p).toBe(true);
    for (const p of ["/api/health", "/api/admin/media", "/", "/shop"]) expect(re.test(p), p).toBe(false);
  });
});
