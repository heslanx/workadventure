<script lang="ts">
    import { onMount, onDestroy } from "svelte";
    import type { Unsubscriber } from "svelte/store";
    import { onboardingStore } from "../../Stores/OnboardingStore";
    import { gameManager } from "../../Phaser/Game/GameManager";
    import { hasMovedEventName } from "../../Phaser/Player/Player";
    import { currentPlayerGroupIdStore } from "../../Stores/CurrentPlayerGroupStore";
    import { inJitsiStore, inLivekitStore } from "../../Stores/MediaStore";
    import type { GameScene } from "../../Phaser/Game/GameScene";
    import OnboardingStep from "./OnboardingStep.svelte";
    import OnboardingHighlight from "./OnboardingHighlight.svelte";
    import { isTourStep } from "./tourSteps";
    import MovementStep from "./Steps/MovementStep.svelte";
    import TourStep from "./Steps/TourStep.svelte";

    let movementTimeout: ReturnType<typeof setTimeout> | null = null;
    let onboardingUnsubscribe: Unsubscriber | undefined = undefined;
    let currentGameScene: GameScene | undefined = undefined;

    // Listen for ESC key to exit onboarding
    const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === "Escape" && $onboardingStore) {
            handleSkip();
        }
    };

    function destroyOnboarding() {
        currentGameScene?.CurrentPlayer?.off(hasMovedEventName, handlePlayerMove);
        if (movementTimeout) clearTimeout(movementTimeout);
        window.removeEventListener("keydown", handleKeyDown);
        if (onboardingUnsubscribe) onboardingUnsubscribe();
    }

    onMount(() => {
        // Listen to player movement for step 2
        currentGameScene = gameManager.getCurrentGameScene();
        currentGameScene?.CurrentPlayer?.on(hasMovedEventName, handlePlayerMove);

        // Auto-start onboarding if not completed (with a small delay to ensure scene is loaded)
        setTimeout(() => {
            if (onboardingStore.isCompleted()) return;

            // Start the onboarding
            onboardingStore.start();
            window.addEventListener("keydown", handleKeyDown);

            // Subscribe to the onboarding store
            onboardingUnsubscribe = onboardingStore.subscribe((step) => {
                if (step === null) {
                    destroyOnboarding();
                }
            });
        }, 800);

        return () => {
            destroyOnboarding();
        };
    });

    onDestroy(() => {
        destroyOnboarding();
    });

    function handlePlayerMove() {
        if ($onboardingStore === "movement") {
            if (movementTimeout) clearTimeout(movementTimeout);
            // Wait 5 seconds after movement, then advance only when no movement key is pressed
            movementTimeout = setTimeout(() => {
                // Advance to the next step only if no movement key is pressed for 2 seconds
                onboardingStore.next();
            }, 1000);
        }
    }

    // The steps that use the one card; the movement step has its own, for the keys it shows.
    let cardStep = $derived.by(() => {
        const step = $onboardingStore;
        return step === null || step === "movement" || !isTourStep(step) ? undefined : step;
    });

    function handleNext() {
        onboardingStore.next();
    }

    function handleSkip() {
        onboardingStore.skip();
    }

    // The tour ends when the member walks into a real conversation: they are past it.
    $effect(() => {
        if ($onboardingStore && ($currentPlayerGroupIdStore !== undefined || $inJitsiStore || $inLivekitStore)) {
            onboardingStore.skip();
        }
    });
</script>

<OnboardingStep>
    {#if $onboardingStore === "movement"}
        <MovementStep onnext={handleNext} onskip={handleSkip} />
    {:else if cardStep !== undefined}
        <TourStep step={cardStep} onnext={handleNext} onskip={handleSkip} />
    {/if}
</OnboardingStep>
<OnboardingHighlight />
