# AGENTS.md - WorkAdventure Monorepo

WorkAdventure is a TypeScript monorepo (npm workspaces) for building collaborative virtual worlds.

## Instruction scope

- The closest `AGENTS.md` to a changed file takes precedence.
- Directories without their own `AGENTS.md` inherit this file and the shared guides below.
- Package scripts and `.github/workflows/continuous_integration.yml` are the source of truth when a documented command drifts.
- Run package scripts from that package's directory unless the command explicitly uses `--workspace`.

## Main projects

- `play/AGENTS.md`: Svelte/Phaser frontend, pusher, and Room API server.
- `back/AGENTS.md`: backend API.
- `map-storage/AGENTS.md`: map storage backend.
- `messages/AGENTS.md`: protobuf sources and generated TypeScript.
- `libs/AGENTS.md`: shared `@workadventure/*` libraries.
- `tests/AGENTS.md`: Playwright end-to-end tests.

## Integration loop

- When several sessions edit this checkout, or you commit, merge or push here: read `docs/integration/LOOP.md` and its queue `docs/integration/STATE.md`. One integrator session is the single git writer.
- For isolated parallel work, create a `git worktree` under `.worktrees/` (see `.worktreeinclude` for untracked local env files).

## Verification & boundaries

- Run package checks serially from each touched package directory (`play/`, `back/`, `map-storage/`, `desktop/electron/`): `npm run typecheck`, `npm run svelte-check`, `npm run lint`, `npm run pretty-check`, and `npm test -- --run` (see `docs/integration/LOOP.md` for Node 24 path and full serial check).
- Never mutate production databases, deploy targets, live webhooks, or external secrets from an agent session.

## Open work

- `docs/TODO.md` is the one register of open work. Read it before starting, add an item in the same change that discovers it, and close an item with the commit or the decision that settled it.

## Shared guidance

For Konclui migration work, read `docs/konclui-migration/README.md` for product contracts, isolated runtime, verification, and ownership. Preserve the upstream guides below.

- `docs/agent/dev-setup.md`
- `docs/agent/lint-format.md`
- `docs/agent/testing-vitest.md`
- `docs/agent/typescript-style.md`
- `docs/agent/error-handling.md`
- `docs/agent/svelte.md`
- `docs/agent/i18n.md`
- `docs/agent/common-issues.md`
- `docs/agent/devtools.md`
