<script lang="ts">
    import { onMount } from "svelte";
    import { derived, get } from "svelte/store";
    import { requestVisitCardsStore, selectedChatIDRemotePlayerStore } from "../../Stores/GameStore";
    import { LL } from "../../../i18n/i18n-svelte";
    import { gameManager } from "../../Phaser/Game/GameManager";
    import { openDirectChatRoom } from "../../Chat/Utils";
    import { focusTrap } from "../../Utils/focusTrap";
    import { surface } from "../../Utils/surfaceTransition";
    import { toastStore } from "../../Stores/ToastStoreSingleton";
    import TextToast from "../Toasts/TextToast.svelte";
    import chat from "../images/chat.png";

    import ButtonClose from "../Input/ButtonClose.svelte";
    import Button from "../UI/Button.svelte";
    import EmptyState from "../UI/EmptyState.svelte";
    import Spinner from "../Icons/Spinner.svelte";
    import { IconAlertTriangle, IconRefresh } from "@wa-icons";

    interface Props {
        visitCardUrl: string;
        isEmbedded?: boolean;
        showSendMessageButton?: boolean;
        maxHeigth?: number;
    }

    let { visitCardUrl, isEmbedded = false, showSendMessageButton = true, maxHeigth = 350 }: Props = $props();
    let w = "100%";
    let h = $state(250);
    let loadState = $state<"loading" | "loaded" | "error">("loading");
    let cvIframe: HTMLIFrameElement | undefined = $state();
    let iframeNonce = $state(0);

    const selectPlayerChatID = get(selectedChatIDRemotePlayerStore);
    // A Woka can be clicked as soon as the map shows, which does not wait for the chat connection: until it exists,
    // the "send message" button stays disabled with a clear reason and spinner.
    const roomCreationInProgress = derived(
        gameManager.chatConnectionStore,
        (chatConnection, set) => {
            if (!chatConnection) {
                set(true);
                return;
            }
            return chatConnection.roomCreationInProgress.subscribe(set);
        },
        true,
    );

    let safeVisitCardUrl = $derived.by(() => {
        if (!visitCardUrl) return undefined;
        try {
            const parsed = new URL(visitCardUrl, window.location.href);
            return parsed.protocol === "http:" || parsed.protocol === "https:"
                ? `${visitCardUrl}&embed=${isEmbedded}${iframeNonce > 0 ? `&retry=${iframeNonce}` : ""}`
                : undefined;
        } catch {
            return undefined;
        }
    });

    $effect(() => {
        if (!safeVisitCardUrl) {
            loadState = "error";
        }
    });

    function closeCard() {
        requestVisitCardsStore.set(null);

        // At the end of the visit card, emit the ask position message to the server
        const currentScerne = gameManager.getCurrentGameScene();
        currentScerne.CurrentPlayer.emitAskPosition();
    }

    function openChat() {
        if (!selectPlayerChatID) return;
        openDirectChatRoom(selectPlayerChatID).catch((error) => {
            console.error(error);
            toastStore.addToast(TextToast, {
                message: $LL.error.errorDialog.summaryClosable(),
                theme: "danger",
            });
        });
        closeCard();
    }

    function retryLoad() {
        loadState = "loading";
        iframeNonce += 1;
    }

    function handleIframeMessage(message: MessageEvent) {
        if (message.data.type === "cvIframeSize") {
            // w = message.data.data.w + "px";
            h = message.data.data.h;
        }
    }

    function onKeyDown(event: KeyboardEvent) {
        if (!isEmbedded && event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            closeCard();
        }
    }

    onMount(() => {
        if (!safeVisitCardUrl) {
            loadState = "error";
        }
    });
</script>

{#snippet cardContent()}
    <div
        class="{isEmbedded ? '' : 'k-chrome rounded-(--k-radius-surface)'} relative overflow-hidden"
        transition:surface
    >
        {#if !isEmbedded}
            <div class="absolute top-2 z-10 {h > maxHeigth ? 'right-5' : 'right-2'}">
                <ButtonClose size="xs" dataTestId="closeVisitCardButton" onclick={closeCard} />
            </div>
        {/if}
        {#if loadState === "loading"}
            <div class="w-full flex justify-center items-center p-6" role="status" aria-busy="true">
                <Spinner size="lg" />
            </div>
        {/if}
        {#if loadState === "error" || !safeVisitCardUrl}
            <div class={isEmbedded ? "p-3" : "px-3 py-6"}>
                <EmptyState
                    role="alert"
                    size="sm"
                    title={$LL.woka.menu.businessCard()}
                    description={$LL.error.errorDialog.summaryClosable()}
                    dataTestId="visit-card-error"
                >
                    {#snippet icon()}
                        <IconAlertTriangle class="size-7 text-(--k-danger-text)" aria-hidden="true" />
                    {/snippet}
                    {#snippet action()}
                        {#if visitCardUrl}
                            <Button variant="secondary" size="sm" onclick={retryLoad} dataTestId="visit-card-retry">
                                {#snippet icon()}
                                    <IconRefresh class="size-4" aria-hidden="true" />
                                {/snippet}
                                {$LL.camera.state.retry()}
                            </Button>
                        {/if}
                    {/snippet}
                </EmptyState>
            </div>
        {:else}
            <div class={isEmbedded ? "" : "px-2 py-4"}>
                <iframe
                    title={$LL.woka.menu.businessCard()}
                    src={safeVisitCardUrl}
                    class="max-h-lg"
                    allow="clipboard-read; clipboard-write {visitCardUrl}"
                    style="width: {isEmbedded ? '100%' : w}; height: {Math.min(h, maxHeigth)}px"
                    class:hidden={loadState !== "loaded"}
                    bind:this={cvIframe}
                    onload={() => (loadState = "loaded")}
                    onerror={() => (loadState = "error")}
                ></iframe>
            </div>
        {/if}
        {#if loadState !== "loading" && !isEmbedded}
            <div
                class="buttonContainer p-2.5 flex flex-row justify-end gap-2 bg-(--k-card) border-t border-solid border-(--k-border-subtle) rounded-b-(--k-radius-surface)"
            >
                {#if selectPlayerChatID && showSendMessageButton}
                    {#if !$roomCreationInProgress}
                        <Button
                            variant="secondary"
                            class="text-nowrap m-2 flex-1 min-w-0"
                            dataTestId="sendMessagefromVisitCardButton"
                            onclick={openChat}
                        >
                            {#snippet icon()}
                                <img src={chat} alt="" class="w-6 h-6 mx-2" draggable="false" />
                            {/snippet}
                            {$LL.menu.visitCard.sendMessage()}
                        </Button>
                    {:else}
                        <Button
                            variant="secondary"
                            class="m-2 flex-1 min-w-0"
                            dataTestId="sendMessagefromVisitCardButton"
                            disabled={true}
                            disabledReason={$LL.chat.createRoom.loadingCreation()}
                            aria-busy="true"
                        >
                            {#snippet icon()}
                                <Spinner size="sm" />
                            {/snippet}
                            {$LL.menu.visitCard.sendMessage()}
                        </Button>
                    {/if}
                {/if}
            </div>
        {/if}
    </div>
{/snippet}

{#if isEmbedded}
    <section class="visitCard w-full">
        {@render cardContent()}
    </section>
{:else}
    <div
        class="visitCard w-full max-w-[320px]"
        role="dialog"
        aria-modal="false"
        aria-label={$LL.woka.menu.businessCard()}
        tabindex="-1"
        use:focusTrap={{ cycle: false }}
        onkeydown={onKeyDown}
    >
        {@render cardContent()}
    </div>
{/if}

<svelte:window onmessage={handleIframeMessage} />

<style>
    .visitCard {
        pointer-events: all;
        z-index: 750;

        iframe {
            border: 0;
            overflow: hidden;

            &.hidden {
                visibility: hidden;
                position: absolute;
            }
        }
    }
</style>
