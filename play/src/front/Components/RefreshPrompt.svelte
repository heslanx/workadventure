<script lang="ts">
    import { onDestroy, onMount } from "svelte";
    import { refreshPromptStore } from "../Stores/RefreshPromptStore";
    import { toastStore } from "../Stores/ToastStoreSingleton";
    import { focusTrap } from "../Utils/focusTrap";
    import { surface } from "../Utils/surfaceTransition";
    import { LL } from "../../i18n/i18n-svelte";
    import Button from "./UI/Button.svelte";
    import RefreshPendingToast from "./Toasts/RefreshPendingToast.svelte";

    /** The toast that stays once the member chose "Not now": a new map change replaces it, never stacks another. */
    const PENDING_TOAST_UUID = "map-refresh-pending";
    /** The countdown is spoken once at the start and once here, never every second. */
    const ANNOUNCE_AT_SECONDS = 10;

    const initialSeconds = $refreshPromptStore?.timeToRefresh ?? 30;
    const deadline = Date.now() + initialSeconds * 1000;

    let remainingSeconds = $state(initialSeconds);
    let announcement = $state($LL.refreshPrompt.countdown({ seconds: initialSeconds }));
    let timeout: ReturnType<typeof setTimeout> | undefined;

    function reloadNow(): void {
        window.location.reload();
    }

    /**
     * Stops the automatic reload for this change: the member may be in a conversation or typing, and a reload loses
     * what they have not sent. The prompt goes, the game takes its keys back, and a toast keeps the way to reload.
     */
    function notNow(): void {
        clearTimeout(timeout);
        timeout = undefined;
        toastStore.addToast(RefreshPendingToast, {}, PENDING_TOAST_UUID);
        refreshPromptStore.set(undefined);
    }

    // Aligned on the deadline, so a tab whose timers were slowed down reloads when it should.
    function tick(): void {
        const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
        if (left !== remainingSeconds && left === ANNOUNCE_AT_SECONDS && initialSeconds > ANNOUNCE_AT_SECONDS) {
            announcement = $LL.refreshPrompt.countdown({ seconds: left });
        }
        remainingSeconds = left;
        if (left <= 0) {
            reloadNow();
            return;
        }
        timeout = setTimeout(tick, 1000);
    }

    onMount(() => {
        timeout = setTimeout(tick, 1000);
    });

    onDestroy(() => {
        clearTimeout(timeout);
    });

    // Closing is safe: nothing is lost by dismissing it.
    function onKeydown(event: KeyboardEvent): void {
        if (event.key !== "Escape") return;
        event.preventDefault();
        notNow();
    }

    const idSuffix = Math.random().toString(36).slice(2);
    const titleId = `refresh-prompt-title-${idSuffix}`;
    const descriptionId = `refresh-prompt-description-${idSuffix}`;
</script>

<svelte:window onkeydown={onKeydown} />

<!-- A dialog, not a page: the member sees where they are, and the safe answer ("Not now") is the one that takes the
     focus, so a key typed as it opens cannot reload the page. The dimming is the one value of the dialogs. -->
<div
    class="refresh fixed inset-0 z-[10000] grid place-items-center p-4 pointer-events-auto"
    data-testid="refresh-prompt"
>
    <div
        class="refresh-dim absolute inset-0 -z-10 pointer-events-none"
        aria-hidden="true"
        transition:surface={{ x: 0, y: 0, scale: 1 }}
    ></div>
    <div
        class="k-chrome flex w-full max-w-md max-h-full flex-col gap-4 overflow-y-auto rounded-lg p-6 text-white"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        tabindex="-1"
        use:focusTrap
        transition:surface
    >
        <h2 id={titleId} class="m-0 text-xl font-bold leading-tight">{$LL.refreshPrompt.title()}</h2>
        <div id={descriptionId} class="flex flex-col gap-2 text-base leading-6">
            <p class="m-0">{$LL.refreshPrompt.description()}</p>
            <!-- Seen as it counts. Assistive technology gets the polite line below instead of a change per second. -->
            <p class="m-0 text-(--k-fg-2)" aria-hidden="true" data-testid="refresh-prompt-countdown">
                {$LL.refreshPrompt.countdown({ seconds: remainingSeconds })}
            </p>
        </div>
        <div
            class="sr-only"
            role="status"
            aria-live="polite"
            aria-atomic="true"
            data-testid="refresh-prompt-announcement"
        >
            {announcement}
        </div>
        <div class="flex flex-wrap justify-end gap-2">
            <Button
                variant="light"
                appearance="ghost"
                class="grow sm:grow-0 pointer-coarse:min-h-11"
                dataTestId="refresh-prompt-not-now"
                onclick={(event) => {
                    event.preventDefault();
                    notNow();
                }}
            >
                {$LL.refreshPrompt.notNow()}
            </Button>
            <Button
                variant="secondary"
                class="grow sm:grow-0 pointer-coarse:min-h-11"
                dataTestId="refresh-prompt-reload-now"
                onclick={(event) => {
                    event.preventDefault();
                    reloadNow();
                }}
            >
                {$LL.refreshPrompt.reloadNow()}
            </Button>
        </div>
    </div>
</div>

<style>
    .refresh {
        font-family: "Urbanist", system-ui, sans-serif;
    }

    /* Dimmed, never blurred, by the one value of the dialogs' scrim. */
    .refresh-dim {
        background: var(--k-scrim, rgb(3 5 26 / 0.62));
    }
</style>
