# UI quality program

Started 2026-11-27 on the owner's instruction. Open work lives in [`docs/TODO.md`](../TODO.md) (T-342 to T-356); this
file holds the standard the work is measured against, the working method, and the log of what was tried, what a
browser confirmed and what was reverted.

## Goal (owner, 2026-11-27)

The WorkAdventure UI at the highest level and working on any device: an impeccable visual identity, no needless
duplication, shared components (box, button, input and the rest) built on good practice (SOLID, DRY), with ReUI
(`/Users/erickheslan/Developments/study/reui`) as the structural reference. The owner named ReUI's boxes as a model.
Everything "odd" in WorkAdventure is in scope. The central usability target: a new person can use the product alone,
by clicking and learning, with no training and no manufactured urgency.

## The standard

The [Design, UI and UX guidelines](ui-ux-guidelines.md), as they apply to a virtual office. A screen is done only when it meets these.

| Rule | What it means here |
| ---- | ------------------ |
| No frustrated click | Every control answers. A blocked one stays focusable with `aria-disabled`, says why in one line and points to the way out (remove, explain, redirect, resolve, in that order). A "did nothing" bug is fixed in the shared component, not on one screen. |
| Door | Relevant data is not dead text. A person, a place, a status or a count opens 2 to 5 likely actions, most likely first, in the same order everywhere. |
| Habits | Measure friction; suggest the next best action; never lose work (drafts, typed text, panel state); never ask what is known; preview in proportion to impact; answer within 100 ms and revert honestly; block dirty input at entry; notify only what can be acted on; show what matters to the role; explain the cause of every automatic change. |
| Signal | `cursor: pointer` on everything clickable. Sound, morphing icons and prefetch may reinforce, never carry, information. No sound on hover. |
| Undo | A click that changes data offers Undo at once, visible long enough and reachable by keyboard. What cannot be undone gets a preview and a proportional confirmation. A failed Undo says why. |
| Cut (lists, filters, URL) | Lists share one filter and sort pattern and keep their state when the view changes. It applies to the people list, the chat room list and the map editor lists. |
| Four states | Every surface that loads data has loading, empty (with a next action), error (with a way out) and partial designed. Unavailable data reads "unavailable", never `0`. |
| One primary action | One main action per region, checked by the squint test: screenshot, blur, rank what is loudest, compare with what should be seen first, fix without deleting, blur again. |
| No silent error | No failure is swallowed or shown as success. A toast alone is not evidence of a failure that needs action. Inspecting an error has no side effect. |
| Copy | Short sentences; periods, commas and parentheses only, no dashes. Buttons use an active, specific verb. Errors say what happened, the impact and the next step. One name per concept. |
| Speed | Feedback within 100 ms, interaction within 200 ms; LCP 2.5 s, INP 200 ms, CLS 0.1 at p75. |
| Access | WCAG 2.2 AA: keyboard and touch first, nothing essential on hover, contrast 4.5:1, state never by colour alone, `prefers-reduced-motion` respected. |

The polish pass for each screen runs in this order, using existing tokens only: icons, text contrast (report the
ratios), corner radius (inner is outer minus padding), shadows and elevation, line spacing, type hierarchy, alignment,
long text with real worst-case content; then larger text sizes and a narrow phone.

Parts of the guide written for record-management products (counters that open the records behind them, automation
run audits, list formats such as board and calendar) have no surface here today. They apply the day such a surface
exists; nothing is built only to satisfy them.

## Method

1. A finding is a hypothesis. Re-open its code anchor before changing anything; a finding the code does not show is
   recorded as "not reproduced".
2. One owner per file set. Lanes share this checkout, add i18n keys only, and commit nothing: the integrator session
   is the single git writer (`docs/integration/LOOP.md`).
3. Each change carries a test that fails when the change is reverted.
4. Static checks run once, serially, after the lanes: the full serial check of `LOOP.md`.
5. Validation in practice: one QA candidate rebuild per wave, then each change is walked in a browser at 1451 by 855
   and 375 by 812, by keyboard, with the failure path forced. Only what the browser confirms stays; the rest is
   reverted or reopened in `docs/TODO.md`.
6. Self-correction without a loop: a failed check goes back to its lane with the output, at most twice. A third
   failure marks the item `blocked` with the evidence and the work moves on.
7. Visible copy is listed under "Copy for the owner's review" before it is treated as final.
8. Every wave ends with an entry in the log below.

## Log

### 2026-11-26: audit

Five lenses (production readiness, usability heuristics, habit loop, interface craft, design critique) read the
client from code: 100 findings, none critical, 18 high, merged into 14 themes. Reports are in
`docs/audits/ui-2026-11-26/` (excluded from git by `.git/info/exclude`, on this Mac only). Nothing was seen running.

### 2026-11-27: wave 1 (in progress)

| Lane | Scope | Items | State |
| ---- | ----- | ----- | ----- |
| A | Error and boot recovery: `ErrorScreen`, `EntryScene`, avatar retry, `Notification` guard | T-343, T-348, T-349 | returned, tests green, not yet seen in a browser |
| B | Shell rail and people panel: names on rail buttons, chat badge, title, retry, walk notice, full names | T-348, T-350, T-351 | returned, tests green, not yet seen in a browser |
| C | Preferences controls: shortcut reset with undo, announced failures, label targets, 44 px targets | T-352 | returned, tests green, not yet seen in a browser |
| Inventory | Shared primitives against ReUI, `primitives-map.md` | T-355 | written, six owner decisions open |

#### What each lane did

Lane A (PROD-01, PROD-02, PROD-03, PROD-04, PROD-09, CRIT-06):
- `ErrorScreen.svelte` derives everything from the store; the countdown restarts on each new error and is cleared on
  change and unmount. Recovery is the one filled button; log out is outlined.
- The "reconnecting" screen shows an outlined "Recarregar a página" (existing key). `ConnectionManager.ts` is
  untouched, so the automatic retry is unchanged and there is no "try now" that skips the wait.
- `EntryScene.ts` sends a failed locale or plugin load to `errorScreenStore`. The base locale is tried first; fully
  offline the screen can still show with empty labels (the base locale is a lazy chunk).
- Both avatar scenes clear the failure on retry and show progress; customize keeps the editor mounted on a validation
  or save error. Literals moved to `$LL.woka.*`.
- `browserNotificationsAvailable()` guards the notification paths and warns once.
- Tests: 4 new files; 7 files, 24 tests green; each red against HEAD.
- Left: the rest of the error screen's look (pixel font, GIF, backdrop); `SettingsSubMenu.svelte:209-213` still reads
  `Notification.permission` unguarded; `Utils/locales.ts` caches a rejected promise; the customize tabs and heading are
  still English literals. All under T-343, T-349 and T-353.

Lane B (CRIT-05 rail, HOOK-13, CRIT-04, PROD-11, PROD-06, BI-01):
- Each rail button shows its name beside it after 500 ms of hover and at once on keyboard focus; `aria-label` stays
  the accessible name. Search shows its shortcut in a `kbd`.
- `Shell/stores/chatUnreadStore.ts` sums the two counters the dock sums; the rail badge caps at "99+". The dock's
  upstream `ChatMenuItem.svelte` still does its own sum: one rule, two implementations, to merge through a port.
- The people panel's title is "Pessoas" (existing key). The unavailable state has "Tentar de novo" with progress.
- The walk notice says "Procurando {name}." on press and "Indo até" only once the player follows a path; no answer in
  5 s reports "not found", no step in 3 s reports "did not start"; failures do not fade.
- Missing port: `RoomConnection.ts:726-734` swallows the result of `scene.moveTo`, so the reason a walk did not start
  and a cancelled walk are not observable. Recorded in T-350.
- Names and places wrap in full instead of an ellipsis (a tap on the row is the walk, so a reveal had nowhere to live).
- Tests: 50 files, 772 tests green in Shell and Presence; red against HEAD.
- Left: on a touch tablet the rail names show only with keyboard focus; `peopleList.goFailed` gives no next step.

Lane C (BI-02, BI-03, BI-04, BI-05):
- Reset-all is a danger button with no chevron. Any reset snapshots the overrides and shows Undo with a status text;
  Undo stays until another shortcut changes or the section closes; a failed Undo says why and can be retried.
- New `PrefNote.svelte` announces failures for Choice, Toggle, Select and Slider.
- Title and note are a `<label for>` in Toggle, Select and Slider.
- Under `(pointer: coarse), (max-width: 720px)`: tabs, segments, buttons and select are at least 44 px, close is 44 by
  44, the switch keeps 40 by 24 with a 44 by 44 hit area, the slider gets a 44 px box and a 24 px thumb.
- Tests: 220 green in Preferences plus the architecture test; 22 red against HEAD.
- Left: "Usar aqui" also removes another action's shortcut with no Undo; `PrefRow` still always draws the chevron.

Inventory (`docs/audits/ui-2026-11-26/primitives-map.md`):
- ReUI's "box" is its Frame (`registry-reui/bases/base/reui/frame.tsx`): a tray with a 1 px border, 3 px padding and
  gap, holding one or more panels that each have their own border, fill and a concentric radius (outer minus padding
  minus 1 px); header and footer sit on the tray; one `spacing` prop sets the density; variants `stacked` and `dense`.
- Highest-value consolidations: settings controls (two sets today), one button family (`Button.svelte` in 94 files,
  `.k-pref-button`, entry pills, raw `.btn`), one icon button (five sizes, three "on" looks), one box (`.k-pref-group`,
  41 upstream `bg-contrast/95` panels, `.k-chrome`), one dialog and one focus ring (nine dialogs, three scrims, three
  z-index bands; the accent ring written 10 times).
- Token gaps counted: 755 Tailwind radius uses, 86 distinct z-index values, 8 control heights, 4 disabled opacities.

Evidence, browser observations and reverts are added here as each lane returns.

#### Baseline in a browser, before wave 1 (2026-11-27)

QA candidate `candidate-6c4c0e178eda` at `http://konclui-qa.localhost:8094/` (the in-app browser pane, 1024 by 768,
then 375 by 812). It is a built image, so it shows the tree before wave 1.

| Finding | Seen | Observation |
| ------- | ---- | ----------- |
| CRIT-04 | confirmed | The people panel's visible title is "Koncluí". |
| CRIT-05 (rail) | confirmed | The pointer over the rail's chat button shows the tile and no name. The buttons do have accessible names ("Pessoas", "Conversa", "Configurações"). |
| BI-08 | confirmed | Preferences, General: the language hint reads "Dos menus e avisos do WorkAdventure". |
| BI-03 | confirmed, measured at 375 by 812 | Tabs 40 px high, switches 40 by 24, close button 40 by 40, select 36 high, "Copiar" button 36 high. The shell's minimum is 44. |
| Contrast, Preferences | passes | Hint 7.52:1 (13 px), section label 8.53:1 (12 px), row title 12.99:1 (14 px), each against its real background. |
| New: wrong host | seen | Opening `http://localhost:8094/` (not the QA host) leaves the logo on screen for ever while the console repeats a blocked request to `/map`. No error screen appears. Same class as PROD-02 and PROD-04: check it again after lane A. |
| New: camera prompt | seen | "Necessário acesso à câmera/microfone": the choice to continue without is a filled red button and "Permitir câmera e microfone" is outlined, so the squint test lands on the wrong action. Added to T-346. |

Not yet looked at: the dock menus, the office menu, chat, the entry screens, the error screen, keyboard order.

#### Wave 1 serial check (2026-11-27, 05:11 to 05:17, Node 24.18.0)

| Command | Result |
| ------- | ------ |
| `npm run typesafe-i18n`, `npm run i18n:check` | pass |
| `npm run typecheck` | fail: 6 errors, all in `Konclui/Preferences/components/ShortcutsPane.test.ts` (new in wave 1) |
| `npm run svelte-check` | fail: the same 6, plus 2 in `Konclui/Presence/components/WalkNotice.svelte` (a union not narrowed) |
| `npm run lint` | fail: new files `FrameRail.test.ts` (9 unused imports) and `WokaScenesRecovery.test.ts`; and files no lane touched: `Chat/Connection/Matrix/tests/*` and `Phaser/Game/TileInteractionController.test.ts` (`unbound-method`) |
| `npm run pretty-check` | fail: 104 files, most of them not touched by wave 1 (cause under investigation in wave 2) |

Wave 1 is therefore not handed to the integrator yet. Each failure in a wave 1 file went to the wave 2 lane that
owns that directory (first repair round of two, method step 6).

### 2026-11-27: wave 2 (in progress)

The owner asked for many Sonnet subagents to fix everything found. Eleven lanes, one owner per file set, rules in
`docs/audits/ui-2026-11-26/WAVE-RULES.md` ("Added for wave 2"). The six open design questions run on the defaults
written there (box as tray and panels, 44 px hit areas, the shell's material for toasts and popups, one status
vocabulary); each is one place to change if the owner decides otherwise.

| Lane | Owns | Items | State |
| ---- | ---- | ----- | ----- |
| Foundation | `konclui.css`, `Konclui/Controls`: tokens, `.k-box`, `.k-button`, focus ring | T-355 | running |
| Presence | `Konclui/Presence`: row actions, empty and other-room states, status tokens | T-350, T-344 | running |
| Menus | `ClientExtensionPoints`, `integration.ts`, `OfficeMenu`, `Components/ActionBar`: settings port, shared rows, status hints, dock "on" | T-345, T-344, T-351 | running |
| Shell | `Konclui/Shell`, `Focus`, `MapTools`, `Reactions`: names on touch, headcount, tokens, motion | T-348, T-351 | running |
| Preferences | `Konclui/Preferences`: row kinds, leave confirmations, Media groups, brand copy | T-342, T-352, T-353 | running |
| Media permission | camera prompt, help popup, a diagnosis function | T-346 | running |
| Errors | `Components/UI`, `Woka`, `EntryScene`, `locales.ts`: error screen look, chunk failures, literals | T-343, T-353 | running |
| Notifications | `Notification`, status rules: unread in the tab title, honest permission asks | T-348 | running |
| Entry flow | `Login`, `EnableCamera`, onboarding: step count, back, name field, tour | T-349 | running |
| Overlays | toasts, popups, modal, tooltip, refresh prompt | T-351 | running |
| Chat and static debt | `Chat`: visible failures, composer; lint and prettier debt | T-353 | running |

Not started, waiting for the owner: what Focus mode is (T-347), the desk flow and events (T-354), which rows each
menu keeps (T-345), when to ask for notifications (T-348), the support contact that replaces upstream's (T-353).

## Copy for the owner's review

New or changed visible strings, by wave. They ship as written until the owner changes them.

### Wave 1 (2026-11-27)

| Key | pt-BR | en-US |
| --- | ----- | ----- |
| `woka.loadError` | Não foi possível carregar os avatares. Verifique sua internet e tente de novo. | We could not load the avatars. Check your connection, then try again. |
| `woka.retry` | Tentar de novo | Try again |
| `woka.customWoka.noPartSelected` | Seu avatar ainda não tem nenhuma parte escolhida. Escolha as opções e toque em Terminar. | Your avatar has no part selected yet. Pick the options, then press Finish. |
| `woka.customWoka.saveError` | Não foi possível salvar seu avatar. Tente de novo. | We could not save your avatar. Try again. |
| `konclui.peopleList.unavailable` (changed) | Não foi possível carregar a lista de pessoas. | The people list could not be loaded. |
| `konclui.peopleList.retry` | Tentar de novo | Try again |
| `konclui.peopleList.finding` | Procurando {name}. | Looking for {name}. |
| `konclui.peopleList.goNotFound` | Não encontramos {name} nesta sala. A pessoa pode ter saído. Tente de novo em instantes. | We could not find {name} in this room. They may have left. Try again in a moment. |
| `konclui.peopleList.goNotStarted` | Não deu para começar a andar até {name}. O caminho pode estar bloqueado. Chegue mais perto pelo mapa e tente de novo. | The walk to {name} could not start. The way may be blocked. Move closer on the map and try again. |
| `konclui.preferences.shortcuts.undo` | Desfazer | Undo |
| `konclui.preferences.shortcuts.resetDone` | Atalho de {action} restaurado | Shortcut for {action} reset |
| `konclui.preferences.shortcuts.resetAllDone` | Todos os atalhos restaurados | Every shortcut reset |
| `konclui.preferences.shortcuts.undoHint` | Dá para desfazer até você mudar um atalho ou sair desta seção | You can undo until you change a shortcut or leave this section |
| `konclui.preferences.shortcuts.undone` | As teclas de antes voltaram | Your previous keys are back |
| `konclui.preferences.shortcuts.undoFailed` | Não deu para desfazer, o navegador não salvou as teclas de antes. Tente de novo ou escolha Mudar em cada atalho. | Could not undo, the browser did not save your previous keys. Try again or choose Change on each shortcut. |
| `konclui.preferences.shortcuts.resetFailed` | Não deu para restaurar, o navegador não salvou a mudança. Tente de novo. | Could not reset, the browser did not save the change. Try again. |

The other 15 locales: `woka.*` is translated (dsb-DE and hsb-DE need a native check, see the queue in
`docs/integration/STATE.md`); `konclui.*` carries the en-US text, as its neighbours do (T-004).

## Owner decisions waiting (shared primitives, T-355)

No visible redesign starts before these are answered. Details in `primitives-map.md`, section 5.

1. Box: ReUI's tray-and-panel (a tray holding bordered panels) or one flat bordered box.
2. Primary button shape: a rectangle with the control radius (8 to 10 px) or a pill.
3. "On" and "selected": one look, or two (a mint fill for toggles, a tint for navigation).
4. Control height: keep 36 px visually with a 44 px hit area, or grow to 40 or 44 px.
5. Upstream popups and toasts lose blur and translucency to match the shell's material.
6. Status colours and names (T-344).
