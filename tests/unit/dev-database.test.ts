import { describe, expect, it } from "vitest";
import cfg from "../../config/dev-database.json";
import { checkDevDatabaseUrls, checkLiveIdentity, diagnoseConnectionError, isRetryableConnectionError, neonEndpointOf } from "@/lib/env/dev-database";

const host = (ep: string, pooled: boolean) => `${ep}${pooled ? "-pooler" : ""}.c-2.ap-southeast-1.aws.neon.tech`;
const url = (ep: string, pooled: boolean, db = "neondb") => `postgresql://role:fake-password@${host(ep, pooled)}/${db}?sslmode=require`;
const DEV = { DATABASE_URL: url(cfg.endpointId, true), DATABASE_URL_UNPOOLED: url(cfg.endpointId, false) };
const PROD_EP = "ep-silent-waterfall-aoncbb1n";
const live = { project: cfg.neonProjectId, branch: cfg.branchId, endpoint: cfg.endpointId, database: cfg.database, readOnly: false };

describe("dev database pin", () => {
  it("pins demo-3d, not production", () => {
    expect(cfg.branchName).toBe("demo-3d");
    expect(cfg.endpointId).toBe("ep-empty-butterfly-aos3lce8");
    expect(cfg.endpointId).not.toBe(PROD_EP);
  });
  it("extracts the endpoint id from pooled and direct hosts", () => {
    expect(neonEndpointOf(host(cfg.endpointId, true))).toBe(cfg.endpointId);
    expect(neonEndpointOf(host(cfg.endpointId, false))).toBe(cfg.endpointId);
    expect(neonEndpointOf("localhost")).toBeNull();
  });
});

describe("checkDevDatabaseUrls", () => {
  it("accepts the pinned pooled + direct pair", () => expect(checkDevDatabaseUrls(DEV, cfg)).toEqual([]));
  it("refuses production URLs in either variable, never naming the password", () => {
    const p = checkDevDatabaseUrls({ DATABASE_URL: url(PROD_EP, true), DATABASE_URL_UNPOOLED: url(PROD_EP, false) }, cfg);
    expect(p).toHaveLength(2);
    expect(p.join(" ")).toMatch(/PRODUCTION/);
    expect(p.join(" ")).not.toMatch(/fake-password/);
  });
  it("refuses another branch's endpoint, missing, malformed and swapped values", () => {
    expect(checkDevDatabaseUrls({ ...DEV, DATABASE_URL: url("ep-other-branch-123", true) }, cfg).join()).toMatch(/is not the demo-3d endpoint/);
    expect(checkDevDatabaseUrls({ DATABASE_URL_UNPOOLED: DEV.DATABASE_URL_UNPOOLED }, cfg).join()).toMatch(/DATABASE_URL is not set/);
    expect(checkDevDatabaseUrls({ ...DEV, DATABASE_URL: `psql '${DEV.DATABASE_URL}'` }, cfg).join()).toMatch(/not a postgres/);
    expect(checkDevDatabaseUrls({ ...DEV, DATABASE_URL: "file:./velora.db" }, cfg).join()).toMatch(/not a postgres/);
    expect(checkDevDatabaseUrls({ DATABASE_URL: DEV.DATABASE_URL_UNPOOLED, DATABASE_URL_UNPOOLED: DEV.DATABASE_URL }, cfg)).toHaveLength(2);
    expect(checkDevDatabaseUrls({ ...DEV, DATABASE_URL: url(cfg.endpointId, true, "other") }, cfg).join()).toMatch(/expected "neondb"/);
  });
});

describe("checkLiveIdentity", () => {
  it("accepts the pinned branch", () => expect(checkLiveIdentity(live, cfg)).toEqual([]));
  it("refuses production, another branch or project, a replica, or a non-Neon server", () => {
    expect(checkLiveIdentity({ ...live, endpoint: PROD_EP }, cfg).join()).toMatch(/PRODUCTION/);
    expect(checkLiveIdentity({ ...live, branch: "br-main-xyz" }, cfg).join()).toMatch(/expected br-morning-field/);
    expect(checkLiveIdentity({ ...live, project: "other" }, cfg).join()).toMatch(/Neon project/);
    expect(checkLiveIdentity({ ...live, readOnly: true }, cfg).join()).toMatch(/read-only/);
    expect(checkLiveIdentity({ ...live, branch: null }, cfg).join()).toMatch(/not a Neon compute/);
  });
});

describe("connection diagnostics", () => {
  it("explains auth failure and retries only while waking", () => {
    expect(diagnoseConnectionError("P1000")).toMatch(/password/);
    expect(isRetryableConnectionError("P1001")).toBe(true);
    expect(isRetryableConnectionError("P1000")).toBe(false);
  });
});
