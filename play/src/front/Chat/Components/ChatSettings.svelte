<script lang="ts">
    import { onDestroy, onMount } from "svelte";
    import { scale } from "../../Utils/reducedMotion";
    import type { MatrixUserSettingsDiagnostics } from "../Connection/ChatConnection";
    import { hasMatrixChatCapabilities } from "../Connection/ChatConnection";
    import Button from "../../Components/UI/Button.svelte";
    import Collapsible from "../../Components/UI/Collapsible.svelte";
    import CopyButton from "../../Components/UI/CopyButton.svelte";
    import EmptyState from "../../Components/UI/EmptyState.svelte";
    import Skeleton from "../../Components/UI/Skeleton.svelte";
    import InputCheckbox from "../../Components/Input/InputCheckbox.svelte";
    import resetKeyStorageConfirmationModal from "../../Components/Menu/ResetKeyStorageConfirmationModal.svelte";
    import LL from "../../../i18n/i18n-svelte";
    import { gameManager } from "../../Phaser/Game/GameManager";
    import { localUserStore } from "../../Connection/LocalUserStore";
    import { clearIgnoredSuggestedRooms, navChat } from "../Stores/ChatStore";
    import { IconCheck, IconChevronLeft, IconLoader } from "@wa-icons";
    import { modals } from "@wa-modals";

    const chat = gameManager.chatConnection;
    const connection = hasMatrixChatCapabilities(chat) ? chat : undefined;

    type FooterAction = "clearSuggested" | "syncAccount";
    let successFlash: FooterAction | null = $state(null);
    let successFlashTimer: ReturnType<typeof setTimeout> | undefined;

    let chatSounds = $state(localUserStore.getChatSounds());
    let loading = $state(true);
    let syncing = $state(false);
    let loadError: string | undefined = $state();
    let data: MatrixUserSettingsDiagnostics | undefined = $state();
    let avatarFailed = $state(false);
    let userIdElement: HTMLElement | undefined = $state();
    let homeserverElement: HTMLElement | undefined = $state();

    function flashSuccess(action: FooterAction) {
        if (successFlashTimer) {
            clearTimeout(successFlashTimer);
        }
        successFlash = action;
        successFlashTimer = setTimeout(() => {
            successFlash = null;
            successFlashTimer = undefined;
        }, 2000);
    }

    function handleClearSuggested() {
        clearIgnoredSuggestedRooms();
        flashSuccess("clearSuggested");
    }

    async function loadDiagnostics() {
        loading = true;
        loadError = undefined;
        try {
            data = await connection?.getMatrixUserSettingsDiagnostics();
            if (!data) {
                loadError = $LL.chat.matrixSettings.notConnected();
            }
        } catch (e) {
            console.error(e);
            loadError = $LL.chat.matrixSettings.loadError();
        } finally {
            loading = false;
        }
    }

    async function syncAccountData() {
        if (!connection) return;
        syncing = true;
        try {
            await connection.syncMatrixGlobalProfileFromLocalWokaAndName(true);
            await loadDiagnostics();
            flashSuccess("syncAccount");
        } catch (e) {
            console.error(e);
            loadError = $LL.chat.matrixSettings.loadError();
        } finally {
            syncing = false;
        }
    }

    function back() {
        navChat.switchToChat();
    }

    onMount(() => {
        loadDiagnostics().catch((error) => console.error(error));
    });

    onDestroy(() => {
        if (successFlashTimer) {
            clearTimeout(successFlashTimer);
        }
    });
</script>

<!-- Escape only goes back while the focus is inside the view, so it never fights the game or a modal. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
    class="flex h-full min-h-0 flex-col text-(--k-fg)"
    data-testid="chatSettings"
    onkeydown={(event) => {
        if (event.key !== "Escape" || event.isComposing || event.defaultPrevented) return;
        event.preventDefault();
        back();
    }}
>
    <div class="flex items-center gap-2 border border-solid border-x-0 border-t-0 border-(--k-border-subtle) p-2">
        <button
            type="button"
            class="k-focus-ring k-press m-0 flex aspect-square h-11 w-11 shrink-0 items-center justify-center rounded-(--k-radius-inner) hover:bg-(--k-hover) transition-colors"
            data-testid="chatSettingsBackButton"
            title={$LL.chat.roomPanel.back()}
            aria-label={$LL.chat.roomPanel.back()}
            onclick={back}
        >
            <IconChevronLeft aria-hidden="true" font-size="20" />
        </button>
        <h2 class="m-0 min-w-0 flex-1 truncate text-base font-bold">{$LL.chat.matrixSettings.title()}</h2>
    </div>

    <div class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto k-scroll-y overscroll-contain px-4 py-4 text-sm">
        <section class="k-box" data-density="sm">
            <div class="k-box-header">
                <h3 class="k-box-title text-xs uppercase tracking-wide text-(--k-fg-muted)">
                    {$LL.chat.matrixSettings.notificationsSection()}
                </h3>
            </div>
            <div class="k-box-panel flex flex-col gap-2">
                <InputCheckbox
                    dataTestId="chatSounds"
                    bind:value={chatSounds}
                    onchange={() => localUserStore.setChatSounds(chatSounds)}
                    label={$LL.menu.settings.chatSounds()}
                />
                <p class="m-0 text-xs text-(--k-fg-muted)">{$LL.chat.matrixSettings.browserNotificationsHint()}</p>
            </div>
        </section>

        {#if loading}
            <div class="k-box" data-density="sm" role="status" aria-busy="true" aria-label={$LL.chat.loader()}>
                <div class="k-box-panel flex flex-col gap-3">
                    <Skeleton class="h-12 w-full" />
                    <Skeleton lines={3} />
                </div>
            </div>
        {:else if loadError}
            <div class="k-box" data-density="sm">
                <div class="k-box-panel">
                    <EmptyState role="alert" size="sm" description={loadError}>
                        {#snippet action()}
                            <Button variant="secondary" size="sm" onclick={() => loadDiagnostics()}>
                                {$LL.chat.timeLine.retry()}
                            </Button>
                        {/snippet}
                    </EmptyState>
                </div>
            </div>
        {:else if data}
            {@const snapshot = data}
            <section class="k-box" data-density="sm">
                <div class="k-box-header">
                    <h3 class="k-box-title text-xs uppercase tracking-wide text-(--k-fg-muted)">
                        {$LL.chat.matrixSettings.profileSection()}
                    </h3>
                </div>
                <div class="k-box-panel flex flex-col gap-3">
                    <div class="flex items-center gap-3">
                        {#if snapshot.profileAvatarPreviewUrl && !avatarFailed}
                            <img
                                src={snapshot.profileAvatarPreviewUrl}
                                alt={$LL.chat.matrixSettings.avatar()}
                                class="h-10 w-10 shrink-0 rounded-lg object-cover"
                                onerror={() => (avatarFailed = true)}
                            />
                        {/if}
                        <span class="min-w-0 flex-1 truncate font-medium text-(--k-fg)">
                            {snapshot.profileDisplayName ?? $LL.chat.matrixSettings.notSet()}
                        </span>
                    </div>
                    <p class="m-0 text-xs text-(--k-fg-muted)">
                        {#if snapshot.profileNeedsSync}
                            {$LL.chat.matrixSettings.needsSyncHint()}
                        {:else}
                            {$LL.chat.matrixSettings.upToDateHint()}
                        {/if}
                    </p>
                    <Button
                        type="button"
                        variant={successFlash === "syncAccount" ? "success" : "secondary"}
                        class={`k-press transition-colors duration-200 ${
                            successFlash === "syncAccount" ? "matrix-settings-btn-success" : ""
                        }`}
                        disabled={syncing}
                        aria-busy={syncing}
                        onclick={syncAccountData}
                    >
                        {#if syncing}
                            <IconLoader aria-hidden="true" class="animate-spin" font-size="1.25rem" />
                            {$LL.chat.matrixSettings.syncing()}
                        {:else if successFlash === "syncAccount"}
                            <span
                                class="flex items-center justify-center gap-2"
                                in:scale={{ duration: 200, delay: 0, opacity: 0.5, start: 0.85 }}
                            >
                                <IconCheck aria-hidden="true" font-size="1.25rem" class="shrink-0 k-icon-pop" />
                                {$LL.chat.matrixSettings.actionDone()}
                            </span>
                        {:else}
                            {$LL.chat.matrixSettings.syncButton()}
                        {/if}
                    </Button>
                </div>
            </section>

            <section class="k-box" data-density="sm">
                <div class="k-box-header">
                    <h3 class="k-box-title text-xs uppercase tracking-wide text-(--k-fg-muted)">
                        {$LL.chat.matrixSettings.securitySection()}
                    </h3>
                </div>
                <div class="k-box-panel flex flex-col gap-3">
                    <p class="m-0 text-xs text-(--k-fg-muted)">{$LL.chat.matrixSettings.securityHint()}</p>
                    <Button
                        type="button"
                        variant="danger"
                        appearance="border"
                        dataTestId="resetKeyStorageButton"
                        onclick={() => modals.open(resetKeyStorageConfirmationModal)}
                    >
                        {$LL.menu.chat.resetKeyStorageUpButtonLabel()}
                    </Button>
                </div>
            </section>

            <div class="k-box" data-density="sm">
                <Collapsible
                    title={$LL.chat.matrixSettings.advancedSection()}
                    triggerClass="text-xs uppercase tracking-wide text-(--k-fg-muted)"
                >
                    <div class="mt-2 flex flex-col gap-2">
                        <div class="k-box-panel flex items-center justify-between gap-2">
                            <div class="min-w-0 flex-1">
                                <div class="text-xs text-(--k-fg-muted)">
                                    {$LL.chat.matrixSettings.matrixUserId()}
                                </div>
                                <div bind:this={userIdElement} class="break-all text-sm text-(--k-fg)">
                                    {snapshot.matrixUserId}
                                </div>
                            </div>
                            <CopyButton
                                text={snapshot.matrixUserId}
                                fallbackElement={userIdElement}
                                label={$LL.chat.matrixSettings.copy()}
                                copiedLabel={$LL.chat.matrixSettings.copied()}
                                failedLabel={$LL.chat.copyFailed()}
                                size="sm"
                                variant="ghost"
                                showStatus
                            />
                        </div>
                        <div class="k-box-panel flex items-center justify-between gap-2">
                            <div class="min-w-0 flex-1">
                                <div class="text-xs text-(--k-fg-muted)">
                                    {$LL.chat.matrixSettings.homeserver()}
                                </div>
                                <div bind:this={homeserverElement} class="break-all text-sm text-(--k-fg)">
                                    {snapshot.homeserverUrl}
                                </div>
                            </div>
                            <CopyButton
                                text={snapshot.homeserverUrl}
                                fallbackElement={homeserverElement}
                                label={$LL.chat.matrixSettings.copy()}
                                copiedLabel={$LL.chat.matrixSettings.copied()}
                                failedLabel={$LL.chat.copyFailed()}
                                size="sm"
                                variant="ghost"
                                showStatus
                            />
                        </div>
                        <div class="k-box-panel flex flex-col gap-2">
                            <p class="m-0 text-xs text-(--k-fg-muted)">
                                {$LL.chat.matrixSettings.clearSuggestedRoomsHint()}
                            </p>
                            <Button
                                type="button"
                                variant={successFlash === "clearSuggested" ? "success" : "light"}
                                appearance={successFlash === "clearSuggested" ? "filled" : "border"}
                                class={`k-press transition-colors duration-200 ${
                                    successFlash === "clearSuggested" ? "matrix-settings-btn-success" : ""
                                }`}
                                onclick={handleClearSuggested}
                            >
                                {#if successFlash === "clearSuggested"}
                                    <span
                                        class="flex items-center justify-center gap-2"
                                        in:scale={{ duration: 200, delay: 0, opacity: 0.5, start: 0.85 }}
                                    >
                                        <IconCheck aria-hidden="true" font-size="1.25rem" class="shrink-0 k-icon-pop" />
                                        {$LL.chat.matrixSettings.actionDone()}
                                    </span>
                                {:else}
                                    {$LL.chat.matrixSettings.clearSuggestedRoomsButton()}
                                {/if}
                            </Button>
                        </div>
                    </div>
                </Collapsible>
            </div>
        {/if}
    </div>
</div>

<style>
    /* -global- keeps the keyframe name un-hashed so the :global() rule below can reference it. */
    @keyframes -global-matrix-settings-success-pop {
        0% {
            transform: scale(1);
        }
        40% {
            transform: scale(1.035);
        }
        100% {
            transform: scale(1);
        }
    }
    /* Global so it survives on the <button> that <Button> renders (scoped CSS would not reach it). */
    :global(.matrix-settings-btn-success) {
        animation: matrix-settings-success-pop 0.55s cubic-bezier(0.34, 1.25, 0.64, 1);
    }
</style>
