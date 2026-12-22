import fs from "node:fs";
import path from "node:path";

/** Shared by the static route tests: the API route files, and each exported HTTP handler with its source text. */
export const routeFiles = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? routeFiles(path.join(dir, e.name)) : e.name === "route.ts" ? [path.join(dir, e.name).split(path.sep).join("/")] : []));

/** Finds both `export async function GET` and `export const GET = ...`, so a handler cannot escape the checks by its form. */
export function handlers(src: string): { method: string; body: string }[] {
  const found = [...src.matchAll(/export\s+(?:async\s+function|function|const|let|var)\s+(GET|POST|PUT|PATCH|DELETE)\b/g)];
  return found.map((m, i) => ({ method: m[1], body: src.slice(m.index!, found[i + 1]?.index ?? src.length) }));
}
