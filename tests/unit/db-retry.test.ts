import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { connectionErrorCode, isRetryable, withConnectionRetry } from "@/lib/db-retry";

const prismaError = (code: string) => Object.assign(new Error(`prisma ${code}`), { code });
const unreachable = () => new Error("Invalid `prisma.product.findMany()` invocation:\n\nCan't reach database server at `ep-x-pooler.example:5432`");
const noSleep = { sleep: async () => {} };

describe("connectionErrorCode", () => {
  it("reads code / errorCode, and recognises the code-less 'Can't reach' message", () => {
    expect(connectionErrorCode(prismaError("P1001"))).toBe("P1001");
    expect(connectionErrorCode(Object.assign(new Error("x"), { errorCode: "P1002" }))).toBe("P1002");
    expect(connectionErrorCode(unreachable())).toBe("P1001");
    expect(connectionErrorCode(new Error("boom"))).toBeUndefined();
    expect(connectionErrorCode(null)).toBeUndefined();
  });
});

describe("isRetryable", () => {
  it("retries a connection that was never established, for reads and writes", () => {
    expect(isRetryable(prismaError("P1001"), "findMany")).toBe(true);
    expect(isRetryable(prismaError("P1001"), "create")).toBe(true);
  });
  it("retries dropped connections and timeouts for reads only (a write may have committed)", () => {
    expect(isRetryable(prismaError("P1017"), "findMany")).toBe(true);
    expect(isRetryable(prismaError("P1002"), "count")).toBe(true);
    expect(isRetryable(prismaError("P1017"), "update")).toBe(false);
    expect(isRetryable(prismaError("P1002"), "create")).toBe(false);
  });
  it("never retries query errors", () => {
    for (const c of ["P2002", "P2025", "P2034", "P1000"]) expect(isRetryable(prismaError(c), "findMany")).toBe(false);
    expect(isRetryable(new Error("boom"), "findMany")).toBe(false);
  });
});

describe("withConnectionRetry", () => {
  it("succeeds after the compute wakes (two P1001 failures, then a result)", async () => {
    const run = vi.fn().mockRejectedValueOnce(unreachable()).mockRejectedValueOnce(prismaError("P1001")).mockResolvedValue("rows");
    const onRetry = vi.fn();
    await expect(withConnectionRetry(run, "findMany", { ...noSleep, onRetry })).resolves.toBe("rows");
    expect(run).toHaveBeenCalledTimes(3);
    expect(onRetry.mock.calls.map((c) => c[0].delayMs)).toEqual([300, 900]);
  });
  it("gives up after the attempt limit and rethrows the original error", async () => {
    const err = prismaError("P1001");
    const run = vi.fn().mockRejectedValue(err);
    await expect(withConnectionRetry(run, "findMany", { ...noSleep, attempts: 3 })).rejects.toBe(err);
    expect(run).toHaveBeenCalledTimes(3);
  });
  it("does not retry a non-retryable error or a write after a dropped connection", async () => {
    const run = vi.fn().mockRejectedValue(prismaError("P2002"));
    await expect(withConnectionRetry(run, "create", noSleep)).rejects.toThrow("P2002");
    const write = vi.fn().mockRejectedValue(prismaError("P1017"));
    await expect(withConnectionRetry(write, "update", noSleep)).rejects.toThrow("P1017");
    expect(run).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledTimes(1);
  });
});

describe("db client wiring", () => {
  it("db.ts applies the retry outside interactive transactions only", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "../../src/lib/db.ts"), "utf8");
    expect(src).toMatch(/\$use\(/);
    expect(src).toMatch(/params\.runInTransaction\s*\?\s*next\(params\)/);
    expect(src).toMatch(/withConnectionRetry\(\(\) => next\(params\), params\.action/);
  });
});
