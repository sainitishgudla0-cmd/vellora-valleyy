/**
 * Local development database identity (`npm run dev:local`, scripts/dev-db.ts). Pure (no `server-only`, no I/O).
 *
 * The local app may use exactly one database: the Neon branch pinned in config/dev-database.json. Nothing here falls
 * back to another database: every check either passes for that branch or fails with a diagnostic.
 *  1. Static: both URLs parse as postgres://, point at the pinned endpoint (pooled or direct host), the pinned database,
 *     and never at a known production endpoint (test-safety.ts).
 *  2. Live: the database's own `neon.project_id` / `neon.branch_id` / `neon.endpoint_id` settings equal the pinned ids
 *     (proves the identity independently of host names and DNS).
 */
import { describeDatabaseUrl, isKnownProductionDbHost } from "./test-safety";

export interface DevDatabaseConfig {
  neonProjectName: string;
  neonProjectId: string;
  branchName: string;
  branchId: string;
  endpointId: string;
  database: string;
}

export interface LiveIdentity {
  project: string | null;
  branch: string | null;
  endpoint: string | null;
  database: string;
  readOnly: boolean;
}

/** The compute endpoint id of a Neon host ("ep-x-y-pooler.c-2.region.aws.neon.tech" -> "ep-x-y"), or null. */
export function neonEndpointOf(host: string): string | null {
  const first = host.toLowerCase().split(".")[0];
  if (!first.startsWith("ep-") || !host.toLowerCase().endsWith(".neon.tech")) return null;
  return first.replace(/-pooler$/, "");
}

const isPooled = (host: string) => host.toLowerCase().split(".")[0].endsWith("-pooler");

/** Static checks on the configured URLs. Returns problems (empty = ok). Never includes credentials. */
export function checkDevDatabaseUrls(env: Record<string, string | undefined>, cfg: DevDatabaseConfig): string[] {
  const problems: string[] = [];
  const pairs: [name: string, wantPooled: boolean][] = [
    ["DATABASE_URL", true],
    ["DATABASE_URL_UNPOOLED", false],
  ];
  for (const [name, wantPooled] of pairs) {
    const raw = env[name];
    if (!raw?.trim()) {
      problems.push(`${name} is not set in .env.development.local.`);
      continue;
    }
    const t = describeDatabaseUrl(raw);
    if (!t) {
      problems.push(`${name} is not a postgres:// URL (check for psql '...' wrapping, quotes or a missing scheme).`);
      continue;
    }
    if (isKnownProductionDbHost(t.host)) {
      problems.push(`${name} points at a PRODUCTION database host (${t.host}). Refusing; dev:local never uses production.`);
      continue;
    }
    const ep = neonEndpointOf(t.host);
    if (ep !== cfg.endpointId) {
      problems.push(`${name} host ${t.host} is not the ${cfg.branchName} endpoint ${cfg.endpointId}.`);
      continue;
    }
    if (isPooled(t.host) !== wantPooled) problems.push(`${name} should use the ${wantPooled ? "pooled (-pooler)" : "direct (no -pooler)"} host.`);
    if (t.database !== cfg.database) problems.push(`${name} database is "${t.database}", expected "${cfg.database}".`);
  }
  return problems;
}

/** Compares what the live database reports about itself with the pinned identity. */
export function checkLiveIdentity(live: LiveIdentity, cfg: DevDatabaseConfig): string[] {
  const problems: string[] = [];
  if (live.endpoint === null || live.branch === null || live.project === null) {
    problems.push("The server did not report neon.project_id/branch_id/endpoint_id: this is not a Neon compute, refusing.");
    return problems;
  }
  if (isKnownProductionDbHost(live.endpoint)) problems.push(`The server reports PRODUCTION endpoint ${live.endpoint}. Refusing.`);
  if (live.project !== cfg.neonProjectId) problems.push(`Neon project is ${live.project}, expected ${cfg.neonProjectId} (${cfg.neonProjectName}).`);
  if (live.branch !== cfg.branchId) problems.push(`Neon branch is ${live.branch}, expected ${cfg.branchId} (${cfg.branchName}).`);
  if (live.endpoint !== cfg.endpointId) problems.push(`Neon endpoint is ${live.endpoint}, expected ${cfg.endpointId}.`);
  if (live.database !== cfg.database) problems.push(`Database is ${live.database}, expected ${cfg.database}.`);
  if (live.readOnly) problems.push("The database is read-only (a read replica?); the app needs the branch's read-write compute.");
  return problems;
}

/** Explains a Prisma connection error code in plain words (no message text, which may echo the URL). */
export function diagnoseConnectionError(code: string | undefined): string {
  switch (code) {
    case "P1000":
      return "Authentication failed: the password in .env.development.local is wrong or was reset. Copy the new strings from Neon Console -> Connect (branch demo-3d) into .env.development.local.";
    case "P1001":
      return "Cannot reach the database server. Check your internet connection, and in the Neon Console that the demo-3d compute exists and is not disabled.";
    case "P1002":
      return "The database server was reached but timed out. Neon may still be waking the compute; try again in a minute.";
    case "P1003":
      return "The database does not exist on this branch.";
    case "P1011":
      return "TLS error opening the connection (keep sslmode=require).";
    case "P1017":
      return "The server closed the connection (compute restarting?).";
    default:
      return `Connection failed (${code ?? "unknown error"}).`;
  }
}

/** Retryable while a suspended Neon compute wakes up. */
export const isRetryableConnectionError = (code: string | undefined) => code === "P1001" || code === "P1002" || code === "P1017";
