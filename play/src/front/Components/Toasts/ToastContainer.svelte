<script lang="ts">
    import type { Snippet } from "svelte";
    import { onDestroy, onMount } from "svelte";
    import { surface } from "../../Utils/surfaceTransition";
    import { toastStore } from "../../Stores/ToastStoreSingleton";
    import { LL } from "../../../i18n/i18n-svelte";
    import { IconCheck, IconCircleX, IconInfoCircle, IconX } from "@wa-icons";

    interface Props {
        extraClasses: string;
        duration?: number;
        toastUuid?: string;
        theme: "success" | "error" | "secondary";
        /** Replaces the default close action (removing the toast) for toasts whose dismissal has side effects. */
        onClose?: () => void;
        /** What happened, in one short line. The body (`children`) goes under it. */
        title?: string;
        /** One more sentence: the impact or what to do now. */
        description?: string;
        /** The icon of the kind (a check, a cross, an info mark). A toast that draws its own icon turns it off. */
        showIcon?: boolean;
        /**
         * The toast stays until someone closes it, whatever `duration` says. For a failure that nobody else reports:
         * a toast alone is not enough evidence, so it must not leave by itself.
         */
        persistent?: boolean;
        children?: Snippet;
        /** The test id of the close button, for a toast whose close is also the way to ignore it. */
        closeTestId?: string;
        /** At most one action (Undo, Retry): it is the one thing the member can do about what the toast says. */
        buttons?: Snippet;
    }

    let {
        extraClasses = "",
        duration = undefined,
        toastUuid = undefined,
        theme = "success",
        onClose = undefined,
        title = undefined,
        description = undefined,
        showIcon = true,
        persistent = false,
        closeTestId = "toast-close-button",
        children,
        buttons,
    }: Props = $props();

    // An error must stay long enough to be read: short durations set by callers are raised to this floor.
    const ERROR_MIN_DURATION_MS = 10000;
    // A toast with an action is reached by keyboard through the whole page, so it waits much longer than a notice.
    const ACTION_MIN_DURATION_MS = 30000;
    // Once the pointer or the focus leaves, the toast waits at least this long before it goes: never a vanishing act.
    const RESUME_FLOOR_MS = 2000;

    // The colours of each kind, written out in full so that Tailwind's scanner finds them. The kind is also the icon's
    // shape and the edge, so the colour is never the only carrier.
    const KINDS = {
        error: { edge: "bg-(--k-danger)", icon: "text-(--k-danger-text)" },
        success: { edge: "bg-(--k-success)", icon: "text-(--k-success-text)" },
        secondary: { edge: "bg-(--k-accent)", icon: "text-(--k-accent)" },
    } as const;
    let kind = $derived(KINDS[theme]);

    let hasAction = $derived(buttons !== undefined);
    // A failure with an action is never timed out; a timed one is raised to the floors above.
    let sticky = $derived(persistent || (theme === "error" && hasAction));
    let effectiveDuration = $derived.by(() => {
        if (sticky || duration === undefined) return undefined;
        let value = duration;
        if (theme === "error") value = Math.max(value, ERROR_MIN_DURATION_MS);
        if (hasAction) value = Math.max(value, ACTION_MIN_DURATION_MS);
        return value;
    });
    let canClose = $derived(onClose !== undefined || (toastUuid !== undefined && toastUuid !== ""));

    let toastElement: HTMLDivElement | undefined = $state(undefined);
    let isHovered = false;
    let hasFocusInside = false;
    let isTimerPaused = $state(false);
    let timeout: ReturnType<typeof setTimeout> | undefined;
    let remainingMs = 0;
    let timerStartedAt = 0;

    function closeToast(): void {
        if (onClose !== undefined) {
            onClose();
            return;
        }
        if (toastUuid !== undefined && toastUuid !== "") {
            toastStore.removeToast(toastUuid);
        }
    }

    function startTimer(theToastUuid: string): void {
        timerStartedAt = Date.now();
        timeout = setTimeout(() => {
            toastStore.removeToast(theToastUuid);
        }, remainingMs);
    }

    function pauseTimer(): void {
        if (timeout === undefined) return;
        clearTimeout(timeout);
        timeout = undefined;
        remainingMs = Math.max(0, remainingMs - (Date.now() - timerStartedAt));
    }

    // Hover or keyboard focus inside the toast holds the auto-dismiss, so it is never removed while being read.
    function updateTimerPause(): void {
        if (toastUuid === undefined) return;
        const shouldPause = isHovered || hasFocusInside;
        isTimerPaused = shouldPause;
        if (shouldPause) {
            pauseTimer();
        } else if (timeout === undefined) {
            remainingMs = Math.max(remainingMs, RESUME_FLOOR_MS);
            startTimer(toastUuid);
        }
    }

    function onPointerEnter(): void {
        isHovered = true;
        updateTimerPause();
    }

    function onPointerLeave(): void {
        isHovered = false;
        updateTimerPause();
    }

    function onFocusIn(): void {
        hasFocusInside = true;
        updateTimerPause();
    }

    function onFocusOut(event: FocusEvent): void {
        if (toastElement && event.relatedTarget instanceof Node && toastElement.contains(event.relatedTarget)) return;
        hasFocusInside = false;
        updateTimerPause();
    }

    onMount(() => {
        if (duration !== undefined && toastUuid === undefined) {
            throw new Error("ToastContainer: if duration is set, toastUuid must be defined");
        }

        if (effectiveDuration !== undefined && toastUuid !== undefined && toastElement !== undefined) {
            const theToastUuid = toastUuid;
            remainingMs = effectiveDuration;
            startTimer(theToastUuid);

            // Only a running timer is held by hover and focus, so the listeners exist only with it.
            const element = toastElement;
            element.addEventListener("pointerenter", onPointerEnter);
            element.addEventListener("pointerleave", onPointerLeave);
            element.addEventListener("focusin", onFocusIn);
            element.addEventListener("focusout", onFocusOut);
            return () => {
                element.removeEventListener("pointerenter", onPointerEnter);
                element.removeEventListener("pointerleave", onPointerLeave);
                element.removeEventListener("focusin", onFocusIn);
                element.removeEventListener("focusout", onFocusOut);
            };
        }
        return undefined;
    });

    onDestroy(() => {
        clearTimeout(timeout);
    });
</script>

<!-- The shell's material (`.k-chrome`: flat, opaque, rimmed, no blur) and the shell's motion (`transition:surface`, from
     the end edge). The kind is told by the icon's shape and by the 3 px edge, never by colour alone. -->
<div
    class="toast-container k-chrome relative flex flex-col rounded-lg text-white min-w-60 min-h-12 max-w-full pointer-events-auto z-20 {extraClasses}"
    style="--k-enter-x: 16px; --k-enter-y: 0px;"
    data-toast-theme={theme}
    bind:this={toastElement}
    transition:surface
>
    <span
        class="toast-edge pointer-events-none absolute inset-y-0 start-0 w-[3px] rounded-s-lg {kind.edge}"
        aria-hidden="true"
    ></span>
    {#if effectiveDuration !== undefined}
        <!-- Time left. Hidden under reduced motion, where it would sit full from the start. -->
        <div class="progress-bar-container" aria-hidden="true">
            <div
                class="progress-bar"
                class:success={theme === "success"}
                class:error={theme === "error"}
                class:secondary={theme === "secondary"}
                style="animation-duration: {effectiveDuration}ms; animation-play-state: {isTimerPaused
                    ? 'paused'
                    : 'running'};"
            ></div>
        </div>
    {/if}

    <div class="flex items-start gap-3 p-3 ps-4">
        {#if showIcon}
            <span
                class="toast-icon mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center {kind.icon}"
                aria-hidden="true"
            >
                {#if theme === "error"}
                    <IconCircleX font-size="1.25rem" />
                {:else if theme === "success"}
                    <IconCheck font-size="1.25rem" />
                {:else}
                    <IconInfoCircle font-size="1.25rem" />
                {/if}
            </span>
        {/if}
        <div class="min-w-0 grow">
            <!-- Only the message is the live region: the close button and the action must not be read as part of it.
                 Polite for information and success, assertive for an error. -->
            <div
                class="toast-message text-start text-sm leading-5 break-words"
                role={theme === "error" ? "alert" : "status"}
                aria-atomic="true"
            >
                {#if title}
                    <p class="m-0 font-semibold">{title}</p>
                {/if}
                {#if description}
                    <p class="m-0 text-(--k-fg-2)">{description}</p>
                {/if}
                {@render children?.()}
            </div>
            {#if buttons}
                <!-- Design-system secondary hover (4.0:1) and danger label (3.1:1) fail 4.5: darker hover, dark label.
                     Buttons keep their look and take a 44 px target on a touch screen. -->
                <div
                    class="toast-actions mt-3 flex flex-wrap items-center gap-2 [&_.btn]:pointer-coarse:min-h-11 [&_.btn-secondary:hover:enabled]:bg-secondary-800 [&_.btn-danger]:text-contrast-900 [&_.btn-danger_.btn-label]:text-contrast-900"
                >
                    {@render buttons()}
                </div>
            {/if}
        </div>
        {#if canClose}
            <button
                type="button"
                class="hit-area-lg m-0 -me-1 p-0 h-8 w-8 shrink-0 flex items-center justify-center rounded bg-transparent text-white/80 hover:bg-white/10 hover:text-white cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--k-accent)"
                aria-label={$LL.notification.closeToast()}
                title={$LL.notification.closeToast()}
                data-testid={closeTestId}
                onclick={(event) => {
                    event.stopPropagation();
                    closeToast();
                }}
            >
                <IconX font-size="1.125rem" aria-hidden="true" />
            </button>
        {/if}
    </div>
</div>

<style>
    .progress-bar-container {
        position: absolute;
        top: 0;
        inset-inline: 0;
        height: 3px;
        overflow: hidden;
        border-start-start-radius: var(--radius-lg);
        border-start-end-radius: var(--radius-lg);
        pointer-events: none;
    }

    .progress-bar {
        height: 100%;
        transform-origin: left center;
        animation-name: progress-fill;
        animation-timing-function: linear;
        animation-fill-mode: forwards;
        will-change: transform;
    }

    .progress-bar.success {
        background: var(--k-success);
    }

    .progress-bar.error {
        background: var(--k-danger);
    }

    .progress-bar.secondary {
        background: var(--k-accent);
    }

    @keyframes progress-fill {
        from {
            transform: scaleX(0);
        }
        to {
            transform: scaleX(1);
        }
    }

    /* The countdown bar shows the time left. Without motion it would sit full from the start, so it is hidden. */
    @media (prefers-reduced-motion: reduce) {
        .progress-bar-container {
            display: none;
        }
    }
</style>
