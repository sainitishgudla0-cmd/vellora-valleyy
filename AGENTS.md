# AGENTS.md

Instructions for any coding agent working in this repository.

The single source of truth is [`CLAUDE.md`](CLAUDE.md): commands, hard safety rules and links to canonical docs. Area rules live in [`.claude/rules/`](.claude/rules/) (plain Markdown, applicable to any agent).

Minimum contract:
- Read `docs/PROGRESS.md` before starting; update it with evidence when you finish.
- Never touch `main`, production databases, deployments, or live payment configuration.
- `npm run verify` must pass before you claim a change works; report anything you could not run.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
