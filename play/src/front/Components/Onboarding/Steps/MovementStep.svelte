<script lang="ts">
    import { onMount, onDestroy } from "svelte";
    import { fly } from "../../../Utils/reducedMotion";
    import LL from "../../../../i18n/i18n-svelte";
    import { isMobileOnboarding, pressedKeysStore } from "../../../Stores/OnboardingStore";
    import { tourPosition } from "../tourSteps";
    import { touchScreenManager } from "../../../Touch/TouchScreenManager";

    interface Props {
        onnext?: () => void;
        onskip?: () => void;
    }

    const { onnext, onskip }: Props = $props();

    let keyboardLayout: "QWERTY" | "AZERTY" = "QWERTY";

    // Map keyboard codes to actual keys based on layout
    // We detect the layout by checking what key is pressed for KeyW
    const getKeyLabel = (code: string): string => {
        switch (code) {
            case "KeyW":
                return keyboardLayout === "AZERTY" ? "Z" : "W";
            case "KeyA":
                return keyboardLayout === "AZERTY" ? "Q" : "A";
            case "KeyS":
                return "S"; // Same in both layouts
            case "KeyD":
                return "D"; // Same in both layouts
            case "ArrowUp":
                return "↑";
            case "ArrowLeft":
                return "←";
            case "ArrowDown":
                return "↓";
            case "ArrowRight":
                return "→";
            default:
                return "";
        }
    };

    // Detect keyboard layout based on the actual key pressed
    function detectKeyboardLayout(event: KeyboardEvent) {
        // KeyW in QWERTY = "w", in AZERTY = "z"
        if (event.code === "KeyW") {
            if (event.key.toLowerCase() === "z") {
                keyboardLayout = "AZERTY";
            } else if (event.key.toLowerCase() === "w") {
                keyboardLayout = "QWERTY";
            }
        }
        // KeyA in QWERTY = "a", in AZERTY = "q"
        else if (event.code === "KeyA") {
            if (event.key.toLowerCase() === "q") {
                keyboardLayout = "AZERTY";
            } else if (event.key.toLowerCase() === "a") {
                keyboardLayout = "QWERTY";
            }
        }
    }

    function handleKeyDown(event: KeyboardEvent) {
        // Detect layout on first key press
        detectKeyboardLayout(event);

        const keyLabel = getKeyLabel(event.code);
        if (keyLabel) {
            // eslint-disable-next-line svelte/prefer-svelte-reactivity
            pressedKeysStore.update((keys) => new Set(keys).add(event.code));
        }
    }

    function handleKeyUp(event: KeyboardEvent) {
        const keyLabel = getKeyLabel(event.code);
        if (keyLabel) {
            pressedKeysStore.update((keys) => {
                // eslint-disable-next-line svelte/prefer-svelte-reactivity
                const next = new Set(keys);
                next.delete(event.code);
                return next;
            });
        }
    }

    onMount(() => {
        // Use capture phase so we receive events before Phaser/game captures them
        window.addEventListener("keydown", handleKeyDown, true);
        window.addEventListener("keyup", handleKeyUp, true);
    });

    onDestroy(() => {
        window.removeEventListener("keydown", handleKeyDown, true);
        window.removeEventListener("keyup", handleKeyUp, true);
        pressedKeysStore.set(new Set());
    });

    function handleNext() {
        onnext?.();
    }

    let position = $derived(tourPosition("movement", $isMobileOnboarding));
</script>

<!-- Mobile onboarding: panel at top so user sees the map and character. Desktop: panel on the right. -->
<section
    class="k-chrome z-[3001] pointer-events-auto fixed rounded-lg p-4 text-(--k-fg) {$isMobileOnboarding
        ? 'left-4 right-4 top-4 mx-auto max-w-lg max-h-[35vh] overflow-y-auto overscroll-contain'
        : 'top-1/2 right-6 w-[min(24rem,calc(100vw-3rem))] -translate-y-1/2'}"
    aria-labelledby="tour-title"
    aria-live="polite"
    data-testid="tour-step-movement"
    in:fly={{ y: $isMobileOnboarding ? -10 : 10, duration: 300 }}
>
    <div class="space-y-3">
        {#if position !== undefined}
            <p class="m-0 text-xs text-(--k-fg-muted)" data-testid="tour-position">
                {$LL.onboarding.position({ current: position.current, total: position.total })}
            </p>
        {/if}
        <h2 id="tour-title" class="m-0 text-lg font-bold leading-tight text-(--k-fg)">
            {$LL.onboarding.movement.title()}
        </h2>
        <p class="m-0 text-sm leading-snug text-(--k-fg-2)">
            {$isMobileOnboarding || touchScreenManager.supportTouchScreen
                ? $LL.onboarding.movement.descriptionTouch()
                : $LL.onboarding.movement.descriptionDesktop()}
        </p>
        {#if !$isMobileOnboarding && !touchScreenManager.supportTouchScreen}
            <div class="flex items-center gap-2 text-xs text-(--k-fg-muted) flex-wrap">
                <kbd
                    class="px-2 py-1 bg-(--k-hover) rounded transition-[background-color,color,scale] duration-150 ease-out motion-reduce:transition-none {$pressedKeysStore.has(
                        'KeyW',
                    )
                        ? 'bg-(--k-accent) text-(--k-on-accent) scale-110'
                        : ''}"
                >
                    {getKeyLabel("KeyW")}
                </kbd>
                <kbd
                    class="px-2 py-1 bg-(--k-hover) rounded transition-[background-color,color,scale] duration-150 ease-out motion-reduce:transition-none {$pressedKeysStore.has(
                        'KeyA',
                    )
                        ? 'bg-(--k-accent) text-(--k-on-accent) scale-110'
                        : ''}"
                >
                    {getKeyLabel("KeyA")}
                </kbd>
                <kbd
                    class="px-2 py-1 bg-(--k-hover) rounded transition-[background-color,color,scale] duration-150 ease-out motion-reduce:transition-none {$pressedKeysStore.has(
                        'KeyS',
                    )
                        ? 'bg-(--k-accent) text-(--k-on-accent) scale-110'
                        : ''}"
                >
                    {getKeyLabel("KeyS")}
                </kbd>
                <kbd
                    class="px-2 py-1 bg-(--k-hover) rounded transition-[background-color,color,scale] duration-150 ease-out motion-reduce:transition-none {$pressedKeysStore.has(
                        'KeyD',
                    )
                        ? 'bg-(--k-accent) text-(--k-on-accent) scale-110'
                        : ''}"
                >
                    {getKeyLabel("KeyD")}
                </kbd>
                <span>{$LL.onboarding.or()}</span>
                <div class="flex gap-1">
                    <kbd
                        class="px-2 py-1 bg-(--k-hover) rounded transition-[background-color,color,scale] duration-150 ease-out motion-reduce:transition-none {$pressedKeysStore.has(
                            'ArrowUp',
                        )
                            ? 'bg-(--k-accent) text-(--k-on-accent) scale-110'
                            : ''}"
                    >
                        ↑
                    </kbd>
                    <kbd
                        class="px-2 py-1 bg-(--k-hover) rounded transition-[background-color,color,scale] duration-150 ease-out motion-reduce:transition-none {$pressedKeysStore.has(
                            'ArrowLeft',
                        )
                            ? 'bg-(--k-accent) text-(--k-on-accent) scale-110'
                            : ''}"
                    >
                        ←
                    </kbd>
                    <kbd
                        class="px-2 py-1 bg-(--k-hover) rounded transition-[background-color,color,scale] duration-150 ease-out motion-reduce:transition-none {$pressedKeysStore.has(
                            'ArrowDown',
                        )
                            ? 'bg-(--k-accent) text-(--k-on-accent) scale-110'
                            : ''}"
                    >
                        ↓
                    </kbd>
                    <kbd
                        class="px-2 py-1 bg-(--k-hover) rounded transition-[background-color,color,scale] duration-150 ease-out motion-reduce:transition-none {$pressedKeysStore.has(
                            'ArrowRight',
                        )
                            ? 'bg-(--k-accent) text-(--k-on-accent) scale-110'
                            : ''}"
                    >
                        →
                    </kbd>
                </div>
            </div>
        {/if}
        <div class="mt-4 flex flex-wrap items-center gap-2">
            <button
                type="button"
                class="h-11 min-w-11 cursor-pointer rounded-full border-0 bg-(--k-accent) px-5 text-base font-semibold text-(--k-on-accent) hover:bg-(--k-accent-hover) active:bg-(--k-accent-active) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--k-accent)"
                data-testid="tour-next"
                onclick={handleNext}
            >
                {$LL.onboarding.movement.next()}
            </button>
            <button
                type="button"
                class="h-11 min-w-11 cursor-pointer rounded-full border-0 bg-transparent px-4 text-base font-semibold text-(--k-fg) hover:bg-(--k-hover) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--k-accent)"
                data-testid="tour-skip"
                onclick={onskip}
            >
                {$LL.onboarding.skipTour()}
            </button>
        </div>
    </div>
</section>
