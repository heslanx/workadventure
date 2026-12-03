<script lang="ts">
    import { fly } from "../../../Utils/reducedMotion";
    import LL from "../../../../i18n/i18n-svelte";
    import { gameManager } from "../../../Phaser/Game/GameManager";
    import { isMobileOnboarding } from "../../../Stores/OnboardingStore";
    import type { TourStep } from "../tourSteps";
    import { tourPosition } from "../tourSteps";

    /** Every step but the movement one, which has its own card for the keys it shows. */
    type CardStep = Exclude<TourStep, "movement">;

    interface Props {
        step: CardStep;
        onnext: () => void;
        onskip: () => void;
    }

    const { step, onnext, onskip }: Props = $props();

    const worldName = gameManager.getCurrentGameScene()?.room?.roomName ?? $LL.onboarding.officeName();

    let position = $derived(tourPosition(step, $isMobileOnboarding));

    // One card for every step of the tour: a title, one idea, the way on, and the way out.
    let title = $derived.by(() => {
        switch (step) {
            case "welcome":
                return $LL.onboarding.welcome.title({ worldName });
            case "people":
                return $LL.onboarding.people.title();
            case "talk":
                return $LL.onboarding.talk.title();
            case "status":
                return $LL.onboarding.status.title();
            case "desk":
                return $LL.onboarding.desk.title();
            case "notifications":
                return $LL.onboarding.notifications.title();
            case "complete":
                return $LL.onboarding.complete.title();
        }
    });
    let description = $derived.by(() => {
        switch (step) {
            case "welcome":
                return $LL.onboarding.welcome.description();
            case "people":
                return $LL.onboarding.people.description();
            case "talk":
                return $LL.onboarding.talk.description();
            case "status":
                return $LL.onboarding.status.description();
            case "desk":
                return $LL.onboarding.desk.description();
            case "notifications":
                return $LL.onboarding.notifications.description();
            case "complete":
                return $LL.onboarding.complete.description({ worldName });
        }
    });
    let nextLabel = $derived.by(() => {
        switch (step) {
            case "welcome":
                return $LL.onboarding.welcome.start();
            case "complete":
                return $LL.onboarding.complete.finish();
            case "people":
                return $LL.onboarding.people.next();
            case "talk":
                return $LL.onboarding.talk.next();
            case "status":
                return $LL.onboarding.status.next();
            case "desk":
                return $LL.onboarding.desk.next();
            case "notifications":
                return $LL.onboarding.notifications.next();
        }
    });
    // The last card closes the tour: there is nothing left to skip.
    let skippable = $derived(step !== "complete");
    let skipLabel = $derived(step === "welcome" ? $LL.onboarding.welcome.skip() : $LL.onboarding.skipTour());
</script>

<!-- Beside the map, never over it: the member keeps playing while the card is open. A phone has the card at the foot. -->
<section
    class="k-chrome z-[3001] pointer-events-auto fixed rounded-lg p-4 text-(--k-fg) {$isMobileOnboarding
        ? 'left-4 right-4 bottom-[4.5rem] mx-auto max-w-lg'
        : 'top-1/2 right-6 w-[min(24rem,calc(100vw-3rem))] -translate-y-1/2'}"
    aria-labelledby="tour-title"
    aria-live="polite"
    data-testid="tour-step-{step}"
    in:fly={{ y: 10, duration: 300 }}
>
    {#if position !== undefined}
        <p class="m-0 mb-1 text-xs text-(--k-fg-muted)" data-testid="tour-position">
            {$LL.onboarding.position({ current: position.current, total: position.total })}
        </p>
    {/if}
    <h2 id="tour-title" class="m-0 text-lg font-bold leading-tight text-(--k-fg)">{title}</h2>
    <p class="m-0 mt-2 text-sm leading-snug text-(--k-fg-2)">{description}</p>
    <div class="mt-4 flex flex-wrap items-center gap-2">
        <button
            type="button"
            class="h-11 min-w-11 cursor-pointer rounded-full border-0 bg-(--k-accent) px-5 text-base font-semibold text-(--k-on-accent) hover:bg-(--k-accent-hover) active:bg-(--k-accent-active) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--k-accent)"
            data-testid="tour-next"
            onclick={onnext}
        >
            {nextLabel}
        </button>
        {#if skippable}
            <button
                type="button"
                class="h-11 min-w-11 cursor-pointer rounded-full border-0 bg-transparent px-4 text-base font-semibold text-(--k-fg) hover:bg-(--k-hover) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--k-accent)"
                data-testid="tour-skip"
                onclick={onskip}
            >
                {skipLabel}
            </button>
        {/if}
    </div>
</section>
