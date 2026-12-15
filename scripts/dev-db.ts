/**
 * Local development database connection manager (Neon branch pinned in config/dev-database.json).
 *
 *   tsx scripts/dev-db.ts check            verify everything, start nothing            (npm run db:dev:check)
 *   tsx scripts/dev-db.ts start            verify, then run `next dev` on that database (npm run dev:local)
 *   tsx scripts/dev-db.ts exec -- <cmd>    verify identity, then run <cmd> with the dev database variables
 *                                          (npm run db:dev:status / db:dev:migrate / db:dev:seed)
 *
 * Credentials come only from .env.development.local (gitignored) and are never printed. There is no fallback: if the
 * pinned branch cannot be verified, nothing starts. Identity is proven by the database's own neon.* settings.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { parseEnv } from "node:util";
import type { PrismaClient } from "@prisma/client";
import cfg from "../config/dev-database.json";
import { warmUpDevServer } from "../src/lib/env/dev-warmup";
import {
  checkDevDatabaseUrls,
  checkLiveIdentity,
  diagnoseConnectionError,
  isRetryableConnectionError,
  type LiveIdentity,
} from "../src/lib/env/dev-database";

// Snapshot the real shell environment NOW: importing @prisma/client later loads .env into process.env.
const SHELL_ENV: Readonly<NodeJS.ProcessEnv> = { ...process.env };
const ROOT = path.resolve(__dirname, "..");
const ENV_FILE = path.join(ROOT, ".env.development.local");
const WAKE_TIMEOUT_MS = Number(process.env.DEV_DB_WAKE_TIMEOUT_MS ?? 90_000);
const DB_KEYS = ["DATABASE_URL", "DATABASE_URL_UNPOOLED", "DISPOSABLE_DB_HOSTS"] as const;

const ok = (m: string) => console.log(`  ✓ ${m}`);
const info = (m: string) => console.log(`    ${m}`);
class Stop extends Error {}
function fail(title: string, details: string[] = []): never {
  console.error(`\n  ✗ ${title}`);
  for (const d of details) console.error(`    - ${d}`);
  console.error("\n  Nothing was started. dev:local never falls back to another database.\n");
  throw new Stop(title);
}
const mask = (s: string) => s.replace(/(postgres(?:ql)?:\/\/[^:\s]*:)[^@\s]*@/gi, "$1***@").replace(/npg_[A-Za-z0-9]+/g, "***");

/** 1-2: load the dev configuration from .env.development.local only. */
function loadDevEnv(): Record<string, string> {
  if (!fs.existsSync(ENV_FILE)) {
    fail(".env.development.local is missing.", [
      `Create it with DATABASE_URL (pooled) and DATABASE_URL_UNPOOLED (direct) for Neon branch ${cfg.branchName}.`,
      `Neon Console -> project ${cfg.neonProjectName} -> Connect -> branch ${cfg.branchName}; pooling on = DATABASE_URL, off = DATABASE_URL_UNPOOLED.`,
    ]);
  }
  const file = parseEnv(fs.readFileSync(ENV_FILE, "utf8")) as Record<string, string>;
  // A DATABASE_URL already exported in the shell would silently win inside Next.js and Prisma: refuse the ambiguity.
  for (const k of ["DATABASE_URL", "DATABASE_URL_UNPOOLED"] as const) {
    const shell = SHELL_ENV[k];
    if (shell && shell !== file[k]) fail(`${k} is set in your shell and differs from .env.development.local.`, [`Unset it (PowerShell: Remove-Item Env:${k}) and run again.`]);
  }
  return file;
}

/** 3: static validation of the URLs. */
function validateUrls(env: Record<string, string>) {
  const problems = checkDevDatabaseUrls(env, cfg);
  if (problems.length) fail("The development database URLs are not valid for this project.", problems);
  ok(`URLs point at ${cfg.branchName} (${cfg.endpointId}), pooled + direct`);
}

type Code = string | undefined;
// Prisma 5 sometimes raises "Can't reach database server" from a raw query WITHOUT errorCode: classify by message.
const codeOf = (e: unknown): Code => {
  const explicit = (e as { errorCode?: string; code?: string })?.errorCode ?? (e as { code?: string })?.code;
  if (explicit) return explicit;
  const msg = String((e as Error)?.message ?? "");
  if (msg.includes("Can't reach database server")) return "P1001";
  if (/timed out/i.test(msg)) return "P1002";
  if (msg.includes("Authentication failed")) return "P1000";
  return undefined;
};

/** 4 + 8: connect, waiting for a suspended compute to wake. */
async function connect(url: string, label: string): Promise<PrismaClient> {
  const started = Date.now();
  let attempt = 0;
  for (;;) {
    attempt++;
    const { PrismaClient } = await import("@prisma/client");
    const db = new PrismaClient({ datasourceUrl: url + (url.includes("connect_timeout=") ? "" : "&connect_timeout=20") });
    try {
      await db.$queryRawUnsafe("select 1");
      ok(`connected (${label}) in ${((Date.now() - started) / 1000).toFixed(1)} s${attempt > 1 ? ` after ${attempt} attempts (compute was waking)` : ""}`);
      return db;
    } catch (e) {
      await db.$disconnect().catch(() => {});
      const code = codeOf(e);
      if (!isRetryableConnectionError(code) || Date.now() - started > WAKE_TIMEOUT_MS) {
        const detail = code ? [] : [`${(e as Error)?.name ?? "Error"}: ${mask(String((e as Error)?.message ?? e)).split("\n").find((l) => l.trim()) ?? ""}`.slice(0, 300)];
        fail(`Cannot connect to ${cfg.branchName} (${label}).`, [diagnoseConnectionError(code), ...detail, `Waited ${Math.round((Date.now() - started) / 1000)} s.`]);
      }
      info(`waiting for the Neon compute to respond (${code}), retrying...`);
      await new Promise((r) => setTimeout(r, Math.min(2000 * attempt, 8000)));
    }
  }
}

/** 5-7: the database's own identity must be the pinned branch, never production. */
async function verifyIdentity(db: PrismaClient, label: string) {
  const [row] = await db.$queryRawUnsafe<
    { project: string | null; branch: string | null; endpoint: string | null; database: string; ro: boolean; pg: string }[]
  >(
    `select current_setting('neon.project_id', true) project, current_setting('neon.branch_id', true) branch,
            current_setting('neon.endpoint_id', true) endpoint, current_database() database, pg_is_in_recovery() ro,
            current_setting('server_version') pg`,
  );
  const live: LiveIdentity = { project: row.project || null, branch: row.branch || null, endpoint: row.endpoint || null, database: row.database, readOnly: row.ro };
  const problems = checkLiveIdentity(live, cfg);
  if (problems.length) fail(`The ${label} connection is not the ${cfg.branchName} branch.`, problems);
  ok(`identity (${label}): project ${live.project}, branch ${live.branch} = ${cfg.branchName}, endpoint ${live.endpoint}, Postgres ${row.pg}, read-write`);
}

/** Optional: with NEON_API_KEY, confirm the branch NAME and that it is not the project's default (production) branch. */
async function verifyBranchViaApi(env: Record<string, string>) {
  const key = env.NEON_API_KEY || process.env.NEON_API_KEY;
  if (!key) {
    info(`(branch name check via Neon API skipped: no NEON_API_KEY; identity rests on the pinned branch id ${cfg.branchId})`);
    return;
  }
  const res = await fetch(`https://console.neon.tech/api/v2/projects/${cfg.neonProjectId}/branches/${cfg.branchId}`, {
    headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
  }).catch(() => null);
  if (!res?.ok) fail("The Neon API did not confirm the branch.", [`HTTP ${res?.status ?? "network error"} for branch ${cfg.branchId}. Check NEON_API_KEY.`]);
  const { branch } = (await res.json()) as { branch?: { name?: string; default?: boolean; primary?: boolean } };
  if (branch?.default || branch?.primary) fail("The Neon API reports this branch as the project's DEFAULT (production) branch. Refusing.");
  if (branch?.name !== cfg.branchName) fail(`The Neon API reports branch name "${branch?.name}", expected "${cfg.branchName}".`);
  ok(`Neon API: branch ${cfg.branchId} is "${branch.name}", not the default branch`);
}

/** Migration state: every migration in prisma/migrations applied, none failed. */
async function checkMigrations(db: PrismaClient): Promise<{ pending: string[]; failed: string[] }> {
  const dir = path.join(ROOT, "prisma", "migrations");
  const local = fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
  const [{ exists }] = await db.$queryRawUnsafe<{ exists: boolean }[]>(`select to_regclass('public._prisma_migrations') is not null as exists`);
  if (!exists) {
    const [{ n }] = await db.$queryRawUnsafe<{ n: number }[]>(`select count(*)::int n from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'`);
    if (n > 0) {
      fail(`${cfg.branchName} has ${n} tables but no Prisma migration history (created by db push): it is not baselined.`, [
        "prisma migrate deploy would refuse it (P3005) and the app would fail with HTTP 500.",
        "Baselining or recreating the branch is a reviewed, approved step (docs/RUNBOOK-DATABASE.md); this tool never does it.",
      ]);
    }
    return { pending: local, failed: [] };
  }
  const rows = await db.$queryRawUnsafe<{ migration_name: string; finished_at: Date | null; rolled_back_at: Date | null }[]>(
    `select migration_name, finished_at, rolled_back_at from _prisma_migrations`,
  );
  const applied = new Set(rows.filter((r) => r.finished_at && !r.rolled_back_at).map((r) => r.migration_name));
  const failed = rows.filter((r) => !r.finished_at && !r.rolled_back_at).map((r) => r.migration_name);
  return { pending: local.filter((m) => !applied.has(m)), failed };
}

/** 9: the generated Prisma client must match prisma/schema.prisma (regenerates when stale). */
async function ensurePrismaClient() {
  const schema = fs.readFileSync(path.join(ROOT, "prisma", "schema.prisma"), "utf8");
  const generatedPath = path.join(ROOT, "node_modules", ".prisma", "client", "schema.prisma");
  const generated = fs.existsSync(generatedPath) ? fs.readFileSync(generatedPath, "utf8") : "";
  if (generated.replace(/\r\n/g, "\n") === schema.replace(/\r\n/g, "\n")) {
    ok("Prisma client matches prisma/schema.prisma");
    return;
  }
  info("Prisma client is stale or missing: running prisma generate...");
  await run(process.execPath, [require.resolve("prisma/build/index.js"), "generate"], { ...SHELL_ENV });
  ok("Prisma client regenerated");
}

function run(cmd: string, args: string[], env: NodeJS.ProcessEnv, shell = false): Promise<number> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { stdio: "inherit", env, cwd: ROOT, shell });
    const forward = (sig: NodeJS.Signals) => child.kill(sig);
    process.on("SIGINT", forward);
    process.on("SIGTERM", forward);
    child.on("exit", (code) => resolve(code ?? 1));
  });
}

const portFree = (port: number) =>
  new Promise<boolean>((resolve) => {
    const s = net.createServer().once("error", () => resolve(false)).once("listening", () => s.close(() => resolve(true)));
    s.listen(port);
  });

async function verify(mode: "check" | "start" | "exec"): Promise<Record<string, string>> {
  console.log(`\n  Velora Valley dev database: Neon ${cfg.neonProjectName} / ${cfg.branchName}\n`);
  const env = loadDevEnv();
  ok(".env.development.local loaded");
  // Before any connection: on Windows a loaded Prisma engine DLL cannot be replaced by `prisma generate`.
  await ensurePrismaClient();
  validateUrls(env);
  const pooled = await connect(env.DATABASE_URL, "pooled");
  try {
    await verifyIdentity(pooled, "pooled");
    await verifyBranchViaApi(env);
    if (mode !== "exec") {
      const { pending, failed } = await checkMigrations(pooled);
      if (failed.length) fail("A migration is recorded as failed on this branch.", [...failed, "Inspect it before anything else (docs/RUNBOOK-DATABASE.md)."]);
      if (pending.length) {
        fail(`${pending.length} migration(s) are not applied on ${cfg.branchName}; the app would fail with HTTP 500.`, [
          pending.length > 3 ? `${pending.slice(0, 3).join(", ")} ... ${pending.at(-1)}` : pending.join(", "),
          "Apply them with: npm run db:dev:migrate (guarded), then run this again.",
        ]);
      }
      ok("all migrations applied, none failed");
    }
  } finally {
    await pooled.$disconnect();
  }
  if (mode !== "check") {
    const direct = await connect(env.DATABASE_URL_UNPOOLED, "direct");
    try {
      await verifyIdentity(direct, "direct");
    } finally {
      await direct.$disconnect();
    }
  }
  return env;
}

async function main() {
  const [mode, ...rest] = process.argv.slice(2);
  if (mode !== "check" && mode !== "start" && mode !== "exec") {
    console.error("usage: tsx scripts/dev-db.ts check | start | exec -- <command>");
    process.exit(2);
  }
  const env = await verify(mode);
  // Children get the shell environment plus the verified dev variables; never values Prisma loaded from .env.
  const childEnv: NodeJS.ProcessEnv = { ...SHELL_ENV, APP_ENV: "development" };
  for (const k of DB_KEYS) if (env[k]) childEnv[k] = env[k];

  if (mode === "check") {
    console.log(`\n  Ready: ${cfg.branchName} verified.\n`);
    return;
  }
  if (mode === "exec") {
    const cmd = rest[0] === "--" ? rest.slice(1) : rest;
    if (!cmd.length) fail("exec needs a command after --");
    console.log(`\n  Running on ${cfg.branchName}: ${mask(cmd.join(" "))}\n`);
    process.exitCode = await run(cmd.join(" "), [], childEnv, true);
    return;
  }
  const port = Number(process.env.PORT ?? 3000);
  if (!(await portFree(port))) fail(`Port ${port} is already in use (another dev server?).`, ["Stop it, or run with PORT=3001."]);
  console.log(`\n  Starting Next.js on ${cfg.branchName}\n  Local:  http://localhost:${port}  (wait for "warm-up done" before opening it)\n`);
  const server = run(process.execPath, [require.resolve("next/dist/bin/next"), "dev", "-p", String(port)], childEnv);
  // Compile a page before any browser or API call reaches the server: avoids the Turbopack reload loop (dev-warmup.ts).
  const base = `http://localhost:${port}`;
  void warmUpDevServer(base, { fetch: (u) => fetch(u, { redirect: "manual", signal: AbortSignal.timeout(120_000) }), sleep: (ms) => new Promise((r) => setTimeout(r, ms)) }).then((w) =>
    console.log(w.ok ? `\n  ✓ warm-up done (GET / answered ${w.status}): open ${base}\n` : `\n  ✗ warm-up failed: ${w.reason}. Check the log above before opening ${base}.\n`),
  );
  process.exitCode = await server;
}

main().catch((e) => {
  if (!(e instanceof Stop)) console.error(`\n  ✗ Unexpected error: ${mask(e instanceof Error ? `${e.name}: ${e.message}` : String(e))}\n`);
  process.exit(1);
});
