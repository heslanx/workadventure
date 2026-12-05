<script lang="ts">
    import { onDestroy } from "svelte";
    import { fly } from "../../../Utils/reducedMotion";
    import LL from "../../../../i18n/i18n-svelte";
    import { analyticsClient } from "../../../Administration/AnalyticsClient";
    import { gameManager } from "../../../Phaser/Game/GameManager";
    import { inviteUserActivated } from "../../../Stores/MenuStore";
    import { isMobileOnboarding } from "../../../Stores/OnboardingStore";
    import OnboardingNav from "../OnboardingNav.svelte";

    interface Props {
        onnext?: () => void;
        onback?: () => void;
    }

    const { onnext, onback }: Props = $props();

    const scene = gameManager.getCurrentGameScene();
    const worldName = scene?.room?.roomName ?? "WorkAdventure";

    let linkCopied = $state(false);
    let copyResetTimeout: ReturnType<typeof setTimeout> | undefined;

    function buildInviteUrl(): string {
        const currentPlayer = scene?.CurrentPlayer;
        const moveHash = currentPlayer ? `#moveTo=${Math.floor(currentPlayer.x)},${Math.floor(currentPlayer.y)}` : "";
        return `${location.origin}${location.pathname}${moveHash}`;
    }

    async function handleInvite() {
        const url = buildInviteUrl();
        try {
            if (navigator.share) {
                await navigator.share({ url });
                analyticsClient.trackAdminEvent("invite.sent", { inviteType: "copy_link" });
            } else if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(url);
                analyticsClient.trackAdminEvent("invite.sent", { inviteType: "copy_link" });
            } else {
                return;
            }
            linkCopied = true;
            if (copyResetTimeout) clearTimeout(copyResetTimeout);
            copyResetTimeout = setTimeout(() => {
                linkCopied = false;
            }, 3000);
        } catch (error: unknown) {
            console.error("Failed to share onboarding invite link", error);
        }
    }

    function handleNext() {
        onnext?.();
    }

    onDestroy(() => {
        if (copyResetTimeout) clearTimeout(copyResetTimeout);
    });
</script>

<!-- Mobile onboarding: panel at bottom. Desktop: panel on the right. -->
<div
    class="z-[3001] pointer-events-auto {$isMobileOnboarding
        ? 'fixed left-4 right-4 bottom-[4.5rem]'
        : 'fixed top-1/2 -right-10 transform -translate-x-14 -translate-y-1/2'}"
>
    <div
        class="bg-contrast/90 backdrop-blur-lg rounded-lg p-4 sm:p-6 w-full max-w-lg shadow-lg border border-white/20 {$isMobileOnboarding
            ? 'mx-auto max-h-[50vh] overflow-y-auto'
            : ''}"
        in:fly={{ y: $isMobileOnboarding ? 10 : 10, duration: 400 }}
    >
        <div class="text-center space-y-4 sm:space-y-6">
            <h2 class="text-2xl sm:text-3xl font-bold text-white mb-3 sm:mb-4">
                {$LL.onboarding.complete.title()}
            </h2>
            <p class="text-base sm:text-lg text-white/90 leading-relaxed">
                {$LL.onboarding.complete.description({ worldName })}
            </p>
            <div class="flex flex-wrap justify-center gap-3 pt-4">
                {#if $inviteUserActivated}
                    <button
                        type="button"
                        class="px-4 py-3 min-h-11 bg-white/10 hover:bg-white/20 text-white rounded font-semibold transition-all cursor-pointer"
                        data-testid="onboarding-invite-button"
                        onclick={handleInvite}
                    >
                        {linkCopied ? $LL.menu.invite.copied() : $LL.menu.invite.share()}
                    </button>
                {/if}
                <button
                    type="button"
                    class="px-5 py-3 sm:px-6 min-h-11 bg-secondary hover:bg-secondary-800 text-white rounded font-semibold transition-all cursor-pointer"
                    data-onboarding-primary
                    onclick={handleNext}
                >
                    {$LL.onboarding.complete.finish()}
                </button>
            </div>
            <OnboardingNav {onback} showSkip={false} />
        </div>
    </div>
</div>
