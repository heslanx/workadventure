<script lang="ts">
    import { onMount } from "svelte";
    import type { MatrixChatConnectionLike, MatrixPeerProfileDiagnostics } from "../Connection/ChatConnection";
    import ButtonClose from "../../Components/Input/ButtonClose.svelte";
    import Button from "../../Components/UI/Button.svelte";
    import CopyButton from "../../Components/UI/CopyButton.svelte";
    import EmptyState from "../../Components/UI/EmptyState.svelte";
    import Skeleton from "../../Components/UI/Skeleton.svelte";
    import LL from "../../../i18n/i18n-svelte";
    import { focusTrap } from "../../Utils/focusTrap";
    import { modals } from "@wa-modals";

    interface Props {
        connection: MatrixChatConnectionLike;
        /** Matrix user ID (@user:server) */
        matrixUserId: string;
        /** Optional label (e.g. WA username) for the dialog title */
        label?: string;
    }

    let { connection, matrixUserId, label = undefined }: Props = $props();

    let loading = $state(true);
    let loadError: string | undefined = $state();
    let data: MatrixPeerProfileDiagnostics | undefined = $state();
    let userIdElement: HTMLElement | undefined = $state();
    let homeserverElement: HTMLElement | undefined = $state();

    async function loadDiagnostics() {
        loading = true;
        loadError = undefined;
        try {
            data = await connection.getMatrixPeerProfileDiagnostics(matrixUserId);
            if (!data) {
                loadError = $LL.chat.matrixPeerProfileDebug.loadError();
            }
        } catch (e) {
            console.error(e);
            loadError = $LL.chat.matrixPeerProfileDebug.loadError();
        } finally {
            loading = false;
        }
    }

    onMount(() => {
        loadDiagnostics().catch((error) => console.error(error));
    });
</script>

<div class="k-scrim pointer-events-auto" role="dialog" aria-modal="true" aria-labelledby="matrix-peer-debug-title">
    <button
        type="button"
        class="k-scrim-dim cursor-default border-0"
        aria-label={$LL.chat.matrixSettings.close()}
        onclick={() => modals.close()}
    ></button>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <div
        class="k-dialog relative flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-lg bg-contrast/95 text-(--k-fg) shadow-lg pointer-events-auto"
        tabindex="-1"
        use:focusTrap
        onclick={(event) => {
            event.stopPropagation();
        }}
        onkeydown={(event) => {
            if (event.key === "Escape") {
                event.preventDefault();
                modals.close();
            }
        }}
    >
        <div class="flex items-start justify-between gap-3 border-b border-(--k-border-subtle) p-4 sm:p-5">
            <div>
                <h2 id="matrix-peer-debug-title" class="text-lg font-semibold sm:text-xl">
                    {$LL.chat.matrixPeerProfileDebug.title()}{#if label}
                        <span class="text-(--k-fg-2)"> ({label})</span>{/if}
                </h2>
                <p class="mt-1 text-sm text-(--k-fg-muted)">{$LL.chat.matrixPeerProfileDebug.subtitle()}</p>
            </div>
            <ButtonClose dataTestId="close-matrix-peer-debug" size="sm" onclick={() => modals.close()} />
        </div>

        <div class="min-h-0 flex-1 overflow-y-auto k-scroll-y overscroll-contain px-4 py-3 sm:px-5 sm:py-4">
            {#if loading}
                <div class="flex flex-col gap-3 py-4" role="status" aria-busy="true" aria-label={$LL.chat.loader()}>
                    <Skeleton class="h-14 w-full" />
                    <Skeleton lines={3} />
                </div>
            {:else if loadError}
                <EmptyState role="alert" size="sm" description={loadError}>
                    {#snippet action()}
                        <Button variant="secondary" size="sm" onclick={() => loadDiagnostics()}>
                            {$LL.chat.timeLine.retry()}
                        </Button>
                    {/snippet}
                </EmptyState>
            {:else if data}
                {@const snapshot = data}
                <div class="flex flex-col gap-4 text-sm">
                    <section class="k-box" data-density="sm">
                        <div class="k-box-header">
                            <h3 class="k-box-title text-xs uppercase tracking-wide text-(--k-fg-muted)">
                                {$LL.chat.matrixSettings.identitySection()}
                            </h3>
                        </div>
                        <div class="k-box-panel flex items-center justify-between gap-3">
                            <div class="min-w-0 flex-1">
                                <div class="text-xs text-(--k-fg-muted)">
                                    {$LL.chat.matrixSettings.matrixUserId()}
                                </div>
                                <div bind:this={userIdElement} class="break-all text-xs text-(--k-fg)">
                                    {snapshot.matrixUserId}
                                </div>
                            </div>
                            <CopyButton
                                text={snapshot.matrixUserId}
                                fallbackElement={userIdElement}
                                size="sm"
                                variant="ghost"
                                showStatus
                            />
                        </div>
                        <div class="k-box-panel flex items-center justify-between gap-3">
                            <div class="min-w-0 flex-1">
                                <div class="text-xs text-(--k-fg-muted)">
                                    {$LL.chat.matrixSettings.homeserver()}
                                </div>
                                <div bind:this={homeserverElement} class="break-all text-xs text-(--k-fg)">
                                    {snapshot.homeserverUrl}
                                </div>
                            </div>
                            <CopyButton
                                text={snapshot.homeserverUrl}
                                fallbackElement={homeserverElement}
                                size="sm"
                                variant="ghost"
                                showStatus
                            />
                        </div>
                    </section>

                    <section class="k-box" data-density="sm">
                        <div class="k-box-header">
                            <h3 class="k-box-title text-xs uppercase tracking-wide text-(--k-fg-muted)">
                                {$LL.chat.matrixSettings.profileSection()}
                            </h3>
                        </div>
                        <div class="k-box-panel">
                            <div class="flex justify-between gap-2">
                                <span class="text-(--k-fg-muted)">{$LL.chat.matrixSettings.displayName()}</span>
                                <span class="text-right text-(--k-fg)">
                                    {snapshot.profileDisplayName ?? $LL.chat.matrixSettings.notSet()}
                                </span>
                            </div>
                            <div class="mt-2 flex items-start justify-between gap-2">
                                <span class="shrink-0 text-(--k-fg-muted)">{$LL.chat.matrixSettings.avatar()}</span>
                                <div class="flex min-w-0 flex-1 flex-col items-end gap-1">
                                    {#if snapshot.profileAvatarPreviewUrl}
                                        <img
                                            src={snapshot.profileAvatarPreviewUrl}
                                            alt=""
                                            class="h-12 w-12 rounded-lg object-cover"
                                        />
                                    {/if}
                                    <span class="break-all text-right text-xs text-(--k-fg-2)">
                                        {snapshot.profileAvatarMxc ?? $LL.chat.matrixSettings.notSet()}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </section>
                </div>
            {/if}
        </div>
    </div>
</div>
