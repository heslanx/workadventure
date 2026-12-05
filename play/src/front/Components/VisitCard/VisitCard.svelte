<script lang="ts">
    import { onMount } from "svelte";
    import { derived, get } from "svelte/store";
    import { requestVisitCardsStore, selectedChatIDRemotePlayerStore } from "../../Stores/GameStore";
    import { LL } from "../../../i18n/i18n-svelte";
    import { gameManager } from "../../Phaser/Game/GameManager";
    import { openDirectChatRoom } from "../../Chat/Utils";
    import chat from "../images/chat.png";

    import ButtonClose from "../Input/ButtonClose.svelte";
    import Button from "../UI/Button.svelte";
    import Spinner from "../Icons/Spinner.svelte";
    import { IconLoader } from "@wa-icons";

    interface Props {
        visitCardUrl: string;
        isEmbedded?: boolean;
        showSendMessageButton?: boolean;
        maxHeigth?: number;
    }

    let { visitCardUrl, isEmbedded = false, showSendMessageButton = true, maxHeigth = 350 }: Props = $props();
    let w = "100%";
    let h = $state(250);
    let hidden = $state(true);
    let cvIframe: HTMLIFrameElement;

    const selectPlayerChatID = get(selectedChatIDRemotePlayerStore);
    // A Woka can be clicked as soon as the map shows, which does not wait for the chat connection: until it exists,
    // the "send message" button stays a spinner.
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

    function closeCard() {
        requestVisitCardsStore.set(null);

        // At the end of the visit card, emit the ask position message to the server
        const currentScerne = gameManager.getCurrentGameScene();
        currentScerne.CurrentPlayer.emitAskPosition();
    }

    function openChat() {
        if (!selectPlayerChatID) return;
        openDirectChatRoom(selectPlayerChatID).catch((error) => console.error(error));
        closeCard();
    }

    function handleIframeMessage(message: MessageEvent) {
        if (message.data.type === "cvIframeSize") {
            // w = message.data.data.w + "px";
            h = message.data.data.h;
        }
    }

    onMount(() => {
        cvIframe.onload = () => (hidden = false);
        cvIframe.onerror = () => (hidden = false);
    });
</script>

<section
    class="visitCard {isEmbedded ? 'w-full' : 'max-w-[320px]'}"
    role={isEmbedded ? undefined : "dialog"}
    aria-label={isEmbedded ? undefined : $LL.woka.menu.businessCard()}
>
    <div class="{isEmbedded ? '' : 'bg-contrast/95 rounded-lg'} relative backdrop-blur">
        {#if !isEmbedded}
            <div class="absolute top-2 {h > maxHeigth ? 'right-5' : ' right-2'}">
                <ButtonClose size="xs" dataTestId="closeVisitCardButton" onclick={closeCard} />
            </div>
        {/if}
        {#if hidden}
            <div class="w-full flex justify-center items-center p-4">
                <Spinner size="lg" />
            </div>
        {/if}
        <div class={isEmbedded ? "" : "px-2 py-4"}>
            <iframe
                title={$LL.woka.menu.businessCard()}
                src="{visitCardUrl}&embed={isEmbedded}"
                class="max-h-lg"
                allow="clipboard-read; clipboard-write {visitCardUrl}"
                style="width: {isEmbedded ? '100%' : w}; height: {Math.min(h, maxHeigth)}px"
                class:hidden
                bind:this={cvIframe}
            ></iframe>
        </div>
        {#if !hidden && !isEmbedded}
            <div class="buttonContainer p-2.5 flex flex-row justify-end gap-2 bg-contrast rounded-b-lg">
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
                        <button
                            type="button"
                            class="light cursor-pointer px-3 mb-2 mr-0"
                            data-testid="sendMessagefromVisitCardButton"
                            aria-label={$LL.menu.visitCard.sendMessage()}
                            aria-busy="true"
                            aria-disabled="true"
                        >
                            <IconLoader class="animate-spin" aria-hidden="true" />
                        </button>
                    {/if}
                {/if}
            </div>
        {/if}
    </div>
</section>

<svelte:window
    onmessage={handleIframeMessage}
    onkeydown={(event) => {
        if (!isEmbedded && event.key === "Escape") {
            event.preventDefault();
            closeCard();
        }
    }}
/>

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

        /* Global so it reaches the <button> rendered by <Button> (scoped CSS would not). */
        :global(button) {
            float: right;
        }
    }
</style>
