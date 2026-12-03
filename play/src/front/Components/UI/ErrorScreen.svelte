<script lang="ts">
    import { fade } from "../../Utils/reducedMotion";
    import { errorScreenStore } from "../../Stores/ErrorScreenStore";
    import { gameManager } from "../../Phaser/Game/GameManager";
    import { connectionManager } from "../../Connection/ConnectionManager";

    import LL from "../../../i18n/i18n-svelte";
    import { userIsConnected } from "../../Stores/MenuStore";

    import type { Room } from "../../Connection/Room";
    import ErrorDetails from "./ErrorDetails.svelte";
    import { outlineRecoveryButton, primaryRecoveryButton, quietRecoveryButton } from "./recoveryButtons";
    import { IconAlertTriangle, IconLoader, IconLock, IconRefresh } from "@wa-icons";

    // Follows the store: this screen stays mounted when one error replaces another ("reconnecting", then the
    // server's "unauthorized" or "retry"), so a value read once would keep the previous error's button and countdown.
    let errorScreen = $derived($errorScreenStore);

    let startRoom: Room | undefined = $state();
    try {
        startRoom = gameManager?.currentStartedRoom;
    } catch {
        startRoom = undefined;
    }

    // The four looks of the screen. A type the screen does not know (the server sends a free string) is a plain error,
    // so it still has the reload button.
    let variant = $derived.by<"error" | "unauthorized" | "retry" | "reconnecting">(() => {
        const type = errorScreen?.type;
        return type === "reconnecting" || type === "retry" || type === "unauthorized" ? type : "error";
    });

    // A picture or a logo that the world's admin or the server chose is kept. Nothing is drawn by default: the status
    // icon says what kind of screen this is.
    let logoSrc = $derived(
        variant === "reconnecting" ? undefined : errorScreen?.imageLogo || startRoom?.loginSceneLogo || undefined,
    );
    let mediaSrc = $derived(
        variant === "reconnecting" ? undefined : errorScreen?.image || startRoom?.errorSceneLogo || undefined,
    );

    // The recovery is one filled button: Reload for an error, the server's own button for "retry" (when it allows a manual
    // retry) and for "unauthorized". While it reconnects by itself the page offers only a quiet Reload.
    let hasRecovery = $derived(
        variant === "error" ||
            variant === "unauthorized" ||
            (variant === "retry" && Boolean(errorScreen?.canRetryManual)),
    );
    let recoveryLabel = $derived.by(() => {
        if (variant === "error") return $LL.error.errorScreen.reload();
        const fromServer = errorScreen?.buttonTitle;
        if (fromServer) return fromServer;
        return variant === "unauthorized" ? $LL.menu.profile.logout() : $LL.error.errorScreen.reload();
    });

    function click() {
        if (errorScreen?.type === "unauthorized") connectionManager.logout();
        else window.location.reload();
    }

    function logout() {
        connectionManager.logout();
    }

    function reload() {
        window.location.reload();
    }

    let timeVar = $state(0);

    // The countdown belongs to one error: it restarts when the error changes and stops with the screen.
    $effect(() => {
        timeVar = errorScreen?.timeToRetry ?? 0;
        if (errorScreen?.type !== "retry") return;
        const interval = setInterval(() => {
            if (timeVar <= 1000) {
                clearInterval(interval);
                click();
            }
            timeVar -= 1000;
        }, 1000);
        return () => clearInterval(interval);
    });

    let title = $derived.by(() => {
        if (errorScreen?.clientErrorKind === "network") return $LL.error.errorScreen.networkTitle();
        if (errorScreen?.clientErrorKind === "generic") return $LL.error.errorScreen.genericTitle();
        return errorScreen?.title ?? "";
    });

    // What happened, the impact and what to do now, in one paragraph. For an error raised in the browser the text is
    // ours and translated; for a server error it is the server's own, with the countdown filled in.
    let body = $derived.by(() => {
        if (errorScreen?.clientErrorKind === "network") return $LL.error.errorScreen.networkNextStep();
        if (errorScreen?.clientErrorKind === "generic") return $LL.error.errorScreen.genericNextStep();
        return (errorScreen?.details ?? "").replace("{time}", `${timeVar / 1000}`);
    });

    // Technical details, for support. A screen that mends itself (retry, reconnecting) has none worth reading.
    let detailsText = $derived(
        variant === "retry" || variant === "reconnecting"
            ? ""
            : [
                  errorScreen?.code ? $LL.error.errorScreen.code({ code: errorScreen.code }) : "",
                  errorScreen?.technicalDetails,
              ]
                  .filter(Boolean)
                  .join("\n"),
    );

    // The screen takes the focus, and takes it back when the button that had it goes (one error replaces another), so
    // a keyboard or screen-reader user starts at the top. It does not focus a button: a key pressed by someone who was
    // typing when the connection dropped would reload the page or sign them out.
    let mainElement: HTMLElement | undefined = $state();
    $effect(() => {
        const currentVariant = variant;
        if (currentVariant && mainElement && !mainElement.contains(document.activeElement)) {
            mainElement.focus({ preventScroll: true });
        }
    });

    const iconTone = {
        error: "text-(--k-danger-text)",
        unauthorized: "text-(--k-fg)",
        retry: "text-(--k-fg-2)",
        reconnecting: "text-(--k-accent)",
    } as const;
</script>

{#if errorScreen}
    <main
        class="errorScreen pointer-events-auto absolute top-0 right-0 left-0 z-[700] h-full w-full overflow-y-auto bg-(--k-page) bg-(image:--k-page-backdrop) text-(--k-fg) outline-none"
        data-testid={variant === "reconnecting" ? "reconnecting-error-screen" : undefined}
        tabindex="-1"
        bind:this={mainElement}
        transition:fade={{ duration: 200 }}
    >
        <div
            class="mx-auto flex min-h-full w-full max-w-[26.25rem] flex-col items-center justify-center gap-6 px-4 py-8 text-center"
        >
            {#if logoSrc}
                <img src={logoSrc} alt="" class="max-h-10 max-w-[70%]" draggable="false" />
            {/if}

            {#if mediaSrc}
                <img src={mediaSrc} alt="" class="max-h-16 max-w-full" draggable="false" />
            {:else}
                <div
                    class="flex size-12 items-center justify-center rounded-full border border-solid border-(--k-border) bg-(--k-elevated) {iconTone[
                        variant
                    ]}"
                    aria-hidden="true"
                >
                    {#if variant === "reconnecting"}
                        <IconLoader class="size-6 animate-[spin_2s_linear_infinite]" />
                    {:else if variant === "retry"}
                        <IconRefresh class="size-6" />
                    {:else if variant === "unauthorized"}
                        <IconLock class="size-6" />
                    {:else}
                        <IconAlertTriangle class="size-6" />
                    {/if}
                </div>
            {/if}

            <!-- One announcement when the screen appears. The countdown inside the paragraph changes every second and
                 must not be read out each time, so it opts out of the live region. -->
            <div class="flex flex-col items-center gap-2" role="alert">
                {#if title}
                    <h1
                        class="m-0 text-xl leading-tight font-bold tracking-[-0.01em] text-(--k-fg)"
                        data-testid="error-screen-title"
                    >
                        {title}
                    </h1>
                {/if}
                {#if errorScreen.subtitle}
                    <p class="m-0 text-sm leading-relaxed text-(--k-fg-2)">{errorScreen.subtitle}</p>
                {/if}
                {#if body}
                    <p
                        class="m-0 text-sm leading-relaxed whitespace-pre-line text-(--k-fg-2)"
                        aria-live={variant === "retry" ? "off" : undefined}
                        data-testid="error-screen-body"
                    >
                        {body}
                    </p>
                {/if}
            </div>

            {#if hasRecovery}
                <div class="flex w-full flex-col items-stretch justify-center gap-2 sm:flex-row">
                    <button
                        type="button"
                        class={primaryRecoveryButton}
                        data-testid="error-screen-recovery"
                        onclick={click}
                    >
                        {#if variant !== "unauthorized"}<IconRefresh class="size-5" aria-hidden="true" />{/if}
                        {recoveryLabel}
                    </button>
                    {#if $userIsConnected}
                        <button
                            type="button"
                            class={quietRecoveryButton}
                            data-testid="error-screen-logout"
                            onclick={logout}
                        >
                            {$LL.menu.profile.logout()}
                        </button>
                    {/if}
                </div>
            {:else if variant === "reconnecting"}
                <!-- The connection is retried for ever by itself: this is the way out that does not depend on it.
                     Quiet, because waiting is still the expected thing to do. -->
                <div class="flex w-full flex-col items-stretch justify-center gap-2 sm:flex-row">
                    <button
                        type="button"
                        class={outlineRecoveryButton}
                        data-testid="error-screen-reload"
                        onclick={reload}
                    >
                        <IconRefresh class="size-5" aria-hidden="true" />
                        {$LL.error.errorScreen.reload()}
                    </button>
                </div>
            {/if}

            {#if detailsText}
                <ErrorDetails text={detailsText} />
            {/if}
        </div>
    </main>
{/if}
