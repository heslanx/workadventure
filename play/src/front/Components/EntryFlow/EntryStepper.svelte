<script lang="ts">
    import { LL } from "../../../i18n/i18n-svelte";
    import type { EntryScreen } from "./entryFlow";
    import type { EntrySceneManager } from "./entryFlowSession";
    import { goToStepInEntryFlow, joinEntryFlow } from "./entryFlowSession";
    import { IconCheck } from "@wa-icons";

    interface Props {
        /** The entry screen this indicator sits on. */
        screen: EntryScreen;
        /** The Phaser game, for the screens that have it: the Back control needs it to run the screen before. */
        game?: { scene: EntrySceneManager };
        /** Runs before leaving the current screen via a completed step button. */
        onleave?: () => void;
    }

    let { screen, game, onleave }: Props = $props();

    // One session plans its screens once, so the position does not change while this screen is open.
    // svelte-ignore state_referenced_locally
    const step = joinEntryFlow(screen, game);
    let stepButtons: Array<HTMLButtonElement | undefined> = $state([]);

    const screenName = (entry: EntryScreen): string => {
        switch (entry) {
            case "name":
                return $LL.login.steps.name();
            case "avatar":
                return $LL.login.steps.avatar();
            case "companion":
                return $LL.login.steps.companion();
            case "camera":
                return $LL.login.steps.camera();
        }
    };

    function jumpTo(target: EntryScreen): void {
        onleave?.();
        goToStepInEntryFlow(screen, target, { scene: game?.scene });
    }

    function handleStepKeydown(event: KeyboardEvent, index: number): void {
        const interactiveIndices = stepButtons.map((btn, i) => (btn !== undefined ? i : -1)).filter((i) => i >= 0);
        if (interactiveIndices.length === 0) return;

        const currentPos = interactiveIndices.indexOf(index);
        if (currentPos < 0) return;

        let targetIndex: number | undefined;
        switch (event.key) {
            case "ArrowRight":
                targetIndex = interactiveIndices[(currentPos + 1) % interactiveIndices.length];
                break;
            case "ArrowLeft":
                targetIndex =
                    interactiveIndices[(currentPos - 1 + interactiveIndices.length) % interactiveIndices.length];
                break;
            case "Home":
                targetIndex = interactiveIndices[0];
                break;
            case "End":
                targetIndex = interactiveIndices[interactiveIndices.length - 1];
                break;
            default:
                return;
        }
        event.preventDefault();
        stepButtons[targetIndex]?.focus();
    }
</script>

<!-- One numbered step track per screen in the active session. Completed steps are clickable and keyboard-navigable
     to return directly to an earlier screen; visual step numbers use CSS counters so each step's textContent stays clean. -->
{#if step !== undefined && step.total > 1}
    <nav class="k-stepper w-full max-w-md mx-auto" aria-label={$LL.login.steps.label()} data-testid="entry-stepper">
        <ol class="k-stepper-list m-0 flex list-none items-start gap-2 p-0">
            {#each step.screens as entry, index (entry)}
                {@const completed = index < step.number - 1}
                {@const current = index === step.number - 1}
                <li
                    class="k-stepper-item relative flex flex-1 flex-col items-center min-w-0"
                    aria-current={current ? "step" : undefined}
                >
                    {#if index < step.screens.length - 1}
                        <span class="k-stepper-connector {completed ? 'is-completed' : ''}" aria-hidden="true"></span>
                    {/if}
                    {#if completed}
                        <button
                            bind:this={stepButtons[index]}
                            type="button"
                            class="k-stepper-trigger k-focus-ring flex flex-col items-center gap-1.5 border-0 bg-transparent p-0 text-center cursor-pointer min-h-11 min-w-11"
                            data-entry-step-target={entry}
                            onclick={() => jumpTo(entry)}
                            onkeydown={(event) => handleStepKeydown(event, index)}
                        >
                            <span class="k-stepper-badge is-completed" aria-hidden="true">
                                <IconCheck font-size="14" />
                            </span>
                            <span class="k-stepper-label text-xs font-medium text-(--k-fg-2)">
                                {screenName(entry)}
                            </span>
                        </button>
                    {:else}
                        <span class="k-stepper-static flex flex-col items-center gap-1.5 text-center">
                            <span class="k-stepper-badge" class:is-current={current} aria-hidden="true"></span>
                            <span
                                class="k-stepper-label text-xs {current
                                    ? 'font-semibold text-(--k-fg)'
                                    : 'font-medium text-(--k-fg-muted)'}"
                            >
                                {screenName(entry)}
                            </span>
                        </span>
                    {/if}
                </li>
            {/each}
        </ol>
        <p class="m-0 mt-2 text-center text-xs text-(--k-fg-muted)" data-testid="entry-stepper-position">
            {$LL.login.steps.position({ current: step.number, total: step.total })}
        </p>
    </nav>
{/if}

<style>
    .k-stepper-list {
        counter-reset: entry-step;
    }

    .k-stepper-item {
        counter-increment: entry-step;
    }

    .k-stepper-connector {
        position: absolute;
        top: 13px;
        inset-inline-start: calc(50% + 16px);
        width: calc(100% - 24px);
        height: 2px;
        border-radius: 9999px;
        background: var(--k-border-strong);
        pointer-events: none;
    }

    .k-stepper-connector.is-completed {
        background: var(--k-accent);
    }

    .k-stepper-badge {
        position: relative;
        z-index: 1;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 28px;
        height: 28px;
        border-radius: 9999px;
        border: 1.5px solid var(--k-border-strong);
        background: var(--k-card);
        color: var(--k-fg-2);
        font-size: 12px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        line-height: 1;
    }

    .k-stepper-badge:not(.is-completed)::before {
        content: counter(entry-step);
    }

    .k-stepper-badge.is-current {
        border-color: var(--k-accent);
        background: var(--k-accent);
        color: var(--k-on-accent);
        box-shadow: 0 0 0 3px color-mix(in srgb, var(--k-accent) 22%, transparent);
    }

    .k-stepper-badge.is-completed {
        border-color: var(--k-accent);
        background: color-mix(in srgb, var(--k-accent) 18%, var(--k-card));
        color: var(--k-accent);
    }

    @media (hover: hover) {
        .k-stepper-trigger:hover .k-stepper-badge.is-completed {
            background: var(--k-accent);
            color: var(--k-on-accent);
        }

        .k-stepper-trigger:hover .k-stepper-label {
            color: var(--k-fg);
        }
    }

    .k-stepper-label {
        line-height: 1.25;
        overflow-wrap: anywhere;
    }
</style>
