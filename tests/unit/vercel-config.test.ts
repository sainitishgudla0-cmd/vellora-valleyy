/**
 * M11 P2-T1/P3-T5: the deploy configuration never mutates the database during a build, and the scheduled jobs point at
 * real, bearer-protected internal routes.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "../..");
const vercel = JSON.parse(fs.readFileSync(path.join(root, "vercel.json"), "utf8")) as { buildCommand: string; crons?: { path: string; schedule: string }[]; git?: { deploymentEnabled?: unknown } };
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")) as { scripts: Record<string, string> };

/** Expands `npm run <x>` references so the check sees the whole command the build runs. */
function expand(cmd: string, seen = new Set<string>()): string {
  return cmd.replace(/npm run (?:-s )?([\w:-]+)/g, (_, name: string) => {
    if (seen.has(name) || !pkg.scripts[name]) return `npm run ${name}`;
    seen.add(name);
    return expand(pkg.scripts[name], seen);
  });
}

describe("build never writes to the database (F01)", () => {
  it("the Vercel build command, fully expanded, has no db push, migrate, seed, reset or ad-hoc execute", () => {
    expect(vercel.buildCommand).toBe("npm run vercel-build");
    for (const script of ["vercel-build", "build", "postinstall"]) {
      const full = expand(`npm run ${script}`);
      expect(full, script).not.toMatch(/db push|migrate (deploy|dev|reset|resolve)|db execute|seed|db:setup|db:migrate|db:restore|db:cleanup/);
    }
  });

  it("vercel-build runs the configuration gate first", () => {
    expect(pkg.scripts["vercel-build"].startsWith("npm run env:check")).toBe(true);
  });
});

describe("scheduled jobs (F13)", () => {
  const crons = vercel.crons ?? [];
  // Every 15 minutes or less on Vercel Pro. The production project is on Hobby, which rejects schedules that run more than
  // once a day, so daily is also accepted (RELEASE.md A7); go back to 15 minutes before online payments or emails go live.
  it("expire, reconcile and outbox are scheduled every 15 minutes or, on the Hobby plan, daily", () => {
    expect(crons.map((c) => c.path).sort()).toEqual(["/api/internal/orders/expire", "/api/internal/outbox/process", "/api/internal/payments/reconcile"]);
    for (const c of crons) expect(c.schedule, c.path).toMatch(/^((\*\/(5|10|15)|[\d,]+) \* \* \* \*|\d{1,2} \d{1,2} \* \* \*)$/);
  });

  it("every scheduled path is a GET route that requires the CRON_SECRET bearer", () => {
    for (const c of crons) {
      const file = path.join(root, "src/app", c.path, "route.ts");
      const src = fs.readFileSync(file, "utf8");
      expect(src, c.path).toMatch(/export const GET = withRequestLog\(async function GET/);
      expect(src, c.path).toMatch(/CRON_SECRET/);
      expect(src, c.path).toMatch(/safeEqual\(/);
    }
  });
});

describe("no Git-triggered deployments (M12 main promotion)", () => {
  // Any Vercel project connected to this repository through Git (including one owned by someone else) must not build a
  // push: deployments are made explicitly with the CLI from a verified commit (docs/M12-INDEPENDENT-AUDIT.md).
  it("git.deploymentEnabled is false for every branch", () => {
    expect(vercel.git?.deploymentEnabled).toBe(false);
  });
});
