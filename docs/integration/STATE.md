# Integration state

Owned by the integrator ([`LOOP.md`](LOOP.md)). Status key: `ready`, `waiting` (reason named),
`blocked` (evidence named), `done` (SHA named), `user` (needs a user decision).

## Recovery verification (2026-11-16)

- Codex desktop owns MC/NW integration after the user confirmed e6/f7 paused.
- Candidate `94ea93a31`: generation verified (no ERROR, 602831-byte types), typecheck,
  svelte-check (5784 files, 0 errors, 0 warnings), lint, formatting and locale checks pass.
- Full play Vitest: 275 suites, 1832 passed, 10 skipped. Back: 382 passed, 2 skipped.
  Map-storage: typecheck passes, 119 tests pass.
- Initial analytics suite failure came from a stale persisted transform of import.meta.glob
  referencing a deleted component. Preserved only that cache entry outside node_modules;
  the default full suite then passed. No code change or permanent cache override.
- Evidence: `~/.claude/orchestrate/konclui-native/recovery-codex/evidence/`.
- Recovery commit `c9a608fa9` fixes false Undo success with normal hooks and independent review.
  Focused tests pass (4 cases), combined recovery tests pass (29 cases before final pending-removal regression).
- Current generation passes (no ERROR, 605277-byte types), typecheck passes, svelte-check has 0 errors and 0 warnings.
- Browser Delete then Undo restores the isolated QA chair. Uploaded-file property deletion now
  confirms before mutation, Cancel preserves the file, and confirmed deletion offers no false Undo.
- Tutorial Skip restores focus to the profile control in the real browser. Attachment warnings
  update to the remaining failed file and disappear when none remain. Temporary upload failure injection removed.
- Independent closure review passes with a pending-removal error finding now fixed (13 focused tests pass).
- Onboarding commit `8eba7c9c3` passed normal hooks after correcting four new test typing errors.
- Owned personal-area browser QA passes: warning identifies irreversible uploaded-file loss,
  Cancel preserves the area and object. Evidence: personal-area-upload-warning.png.
- Attachment commit `14da16d19` and uploaded-file guard commit `fd52afc1d` passed normal hooks.
- Final independent GPT6Luna review passes at `fd52afc1d`. Generation, typecheck and
  svelte-check, lint, pretty-check, i18n:check and all serial test suites pass on this HEAD.
- Final play Vitest: 280 suites, 1862 passed, 10 skipped. Back: 382 passed, 2 skipped.
  Map-storage: typecheck passes, 119 tests pass. Logs: evidence/final-*.log.
- Completeness review and affected runtime QA pass. E2E caller scan found three stale
  immediate-delete flows. Commit `444906164` updates them, with normal hooks and scoped
  eslint/Prettier passing. E2E specs were scanned, not executed; browser evidence covers
  the actual confirmation behavior. Product/package gate inputs are unchanged from `fd52afc1d`.
- Independent GPT6Luna E2E delta review passes at `444906164`.
- Integrated and pushed as `b6136db03`. Merge adds only the existing erick-mode skill documentation
  to the reviewed candidate. All workers released. No product gate inputs changed.

## Round 4 in progress

- Login ISSUE-001, ISSUE-002 and ISSUE-008 implemented, independent final review passes.
  Root 6 focused tests pass. Real browser verifies full long draft, validation focus,
  associated error and equal widths at1280px and375px. Final border contrast and enlarged
  text checks remain pending after the last styling correction.
- Camera ISSUE-003 reproduced at a large-map edge. Full visible-area bounds implemented;
  root 32 focused tests pass and independent final review passes. Browser confirms avatar
  outside335px chat, and closed chat restores horizontal map bounds. Final manual-mode
  runtime check remains pending after its review correction.
- Svelte-check reports0errors and0warnings. Scoped eslint and formatting pass.
- macOS locked during final QA. User asked to unlock manually. No bypass attempted.
- Chat Escape ISSUE-007 implementation is in progress using the already-reproduced baseline.
- All round-4 changes are uncommitted. Required final browser QA precedes commits/integration.

## Last green

- `origin/master` = `b6136db03`, HIG round 3 integration, 2026-11-16.
- Product candidate `fd52afc1d`: generation without ERROR and 605277-byte generated types,
  typecheck, svelte-check (0 errors, 0 warnings), lint, pretty-check and i18n:check pass.
- Play: 280 suites, 1862 passed, 10 skipped. Back: 29 suites, 382 passed, 2 skipped.
  Map-storage: typecheck passes, 12 suites, 119 passed.
- `444906164` only updates E2E callers; scoped eslint/Prettier and normal hooks pass.
  E2E specs were scanned, not executed. Real browser confirmation flows passed.
- Independent review passes on the product candidate and final E2E delta. Documentation
  and merge preserve all verified product/package inputs, so those checks are reused.
- Evidence: `~/.claude/orchestrate/konclui-native/recovery-codex/evidence/final-*.log`.
- Integration uses `[skip ci]` to avoid inherited paid GitHub runner workflows. No hook bypass.

## Queue

| # | Item | Producer | Status | Evidence / next |
|---|---|---|---|---|
| 1 | Apple HIG pass, rounds 1 and 2 | workadventure-cb | done | Round 2 landed as `05127a813`..`a3f11a964` (contrast, hit areas, reduced motion, input borders); full check green on `a3f11a964`, pushed as `37636665f`. Open: nobody has looked at the input borders in a browser yet (`style/input.css` moved the colour into `@layer components`) |
| 2 | Dependency upgrades (Vite 8.3, Prettier 3.10, TypeScript 6.0.3, Vitest 5.1) | workadventure-b0 | waiting | New tip `dba158e7d` (5 commits on `78f3f2528`, fetched from `/tmp/wa-upgrade-repo chore/deps-upgrade`). Fix for the red `2c098b31d`: `patches/typesafe-i18n+5.27.1.patch` sets `module: CommonJS` in its transpile step, applied by the root `postinstall`. b0 reports all gates green. Waits for cb's round 3 "done" (cb asked for no host `npm install` until then); then merge, host `npm install`, `rm -f play/src/i18n/i18n-*.ts && npm run typesafe-i18n` with no `ERROR`, full check |
| 3 | Native-speaker review of dsb-DE and hsb-DE strings | user | user | Machine translations in `play/src/i18n/{dsb-DE,hsb-DE}/` (a11y.ts from `bffa20c5b`, earlier keys from the UI polish). Needs a reviewer the loop cannot supply |
| 4 | `.env.bak` at the repo root, untracked | user | user | Keep untracked, move out of the repo, or delete. The loop never reads or commits it |
| 5 | `map-storage` `UploadController` tests stalled 6 s after earlier tests | integrator | done | Cause: `fetch` reused a keep-alive loopback socket the test server was about to drop, so the request waited for the server's 5 s keep-alive timeout. Fix: `server.closeIdleConnections()` after each test; 3 runs 18/18 at the default 5 s timeout, full map-storage suite 119/119 |
| 6 | PR #4, erick-mode skill (docs only) | workadventure-3d | done | Pushed `origin/master` = `3c9bc294a` (fast-forward from `78f3f2528`) on the user's yes |
| 7 | QA findings ISSUE-001..008 (`/tmp/wa-qa/run-20261116T074504Z/`) | workadventure-cb | waiting | Runs as HIG round 4 after round 3 is green; two separate "done" messages. Browser re-test still owes map editor, reduced motion, input.css borders |

## Decisions

- 2026-11-16: the user asked for every change in the checkout, including other sessions' work in
  progress, to land on `master` as granular commits. Batches 1 and 2 were built with `commit-tree`,
  which skipped the hooks and pushed a red `edf4653e9`; from then on commits go through `git commit`.
- 2026-11-16: the coordinator (workadventure-3d) set the order: producer "done", one serial full
  check, granular commits, push only on green, SHA to b0 and 3d.

## Next prompt

L-03 is integrated and pushed. Execute L-04 in bounded verified units, beginning with
LoginScene ISSUE-001, ISSUE-002 and ISSUE-008. Root reproduced all three in the browser.
Then address the remaining browser issues and tracked accessibility concerns, including
replacement of an uploaded sound by a URL without confirmation. Follow with L-05
dependencies, L-06 through L-09 reference UI, and L-10 through L-14 native integration.

## L04 keyboard verification progress

The first Escape implementation passes six component tests. Source review found a remaining nested-menu event-order risk, assigned to a fresh bounded worker. Login and camera independent reviews pass, with final browser verification pending manual Mac unlock. No L04 changes are committed or pushed.

## User steering, Konclui as the original design

The user clarified that the visible upstream design is not the target. Konclui is the fork default across rooms, including absent metadata; only explicit shell:false opts out. Finish the bounded login/chat/camera corrections already in progress, then prioritize native shell activation and parity ahead of additional upstream-only polish. Existing accessibility fixes remain baseline behavior to preserve in Konclui. Do not describe current upstream screenshots as final product approval.

## Explicit priority change

User: make Konclui the global default and perform QA there against local-wa; stop polishing the original UI. L04 upstream work is parked uncommitted, not claimed green. Chat has5eslint errors and1svelte test-type error;8focused tests pass. Login200percent wrapping runtime passes, final review not complete. Camera independent review passes, final manual runtime pending. Preserve all edits; do not continue their polish now. Active work is NW script slice7 then required shell ports and Konclui default. No metadata means enabled; only shell:false opts out.

- Native script slice7 complete in working tree. CHK-PLAY green: generation noERROR/types575304bytes, typecheck0, Svelte0errors0warnings, lint0, prettier0, i18n0,2suites15tests pass. Luna xhigh independent PASS in review/I-05-slice-7-gpt.md. Normal-hook granular commit running, root sole Git writer. Next native slice8 embedded chat then slice10 shell/global activation, per explicit user priority; slice9 remains required before11.

- I05 script slice7 committed b13939b26 through normal hooks, NW clean afterward. All CHK-PLAY checks passed,15focused tests, independent Luna PASS. Active slice8 embeds chat in extension panel. User priority remains global native shell and local-wa parity.

### Native default checkpoint

NW shell activation static review passed, literal metadata.konclui.shell false is the only opt-out. Typecheck and Svelte (0 errors, 0 warnings), scoped ESLint, full lint and i18n passed. Chat component coverage and candidate image build candidate-c45d91ac36b9 are ongoing. Browser QA against local-wa is pending, not claimed green. MC upstream polish remains parked. No new native commit beyond b13939b26.

Handoff requested by user. New13 mounted native chat tests and scoped lint passed, final chat source review passed. Native Docker frontend build failed with npm ECONNRESET before compilation. Theme cascade correction applied but final review/runtime validation pending. No native QA yet; all workers released, task reference browser closed and user page preserved. Exact recovery state in ~/.claude/orchestrate/konclui-native/recovery-codex/checkpoint.md.
