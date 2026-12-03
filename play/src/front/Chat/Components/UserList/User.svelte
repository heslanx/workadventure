<script lang="ts">
    import { AskPositionMessage_AskType, AvailabilityStatus } from "@workadventure/messages";
    import * as Sentry from "@sentry/svelte";
    import highlightWords from "highlight-words";
    import { defaultColor } from "@workadventure/shared-utils";
    import { localUserStore } from "../../../Connection/LocalUserStore";
    import { availabilityStatusStore } from "../../../Stores/MediaStore";
    import { getStatusLabel } from "../../../Utils/AvailabilityStatus";
    import type { ChatUser } from "../../Connection/ChatConnection";
    import { LL } from "../../../../i18n/i18n-svelte";
    import { chatSearchBarValue } from "../../Stores/ChatStore";
    import { resolveChatUserColor } from "../../Connection/Matrix/services/WaMatrixProfileService";
    import { getMatrixClientForChatTint, openDirectChatRoom, openingDirectChatIdsStore } from "../../Utils";
    import { gameManager } from "../../../Phaser/Game/GameManager";
    import { analyticsClient } from "../../../Administration/AnalyticsClient";
    import Tooltip from "../../../Components/UI/Tooltip.svelte";
    import Avatar from "../Avatar.svelte";
    import UserActionButton from "./UserActionButton.svelte";
    import { IconLoader, IconSend } from "@wa-icons";

    interface Props {
        user: ChatUser;
        isMatrixChatEnabled: boolean;
    }

    let { user, isMatrixChatEnabled = true }: Props = $props();

    let { chatId, availabilityStatus, username = "", color, isAdmin, pictureStore } = $derived(user);

    /** Tint: local name, Matrix `account_data`, or peer cache — deps keep the row in sync. */
    let resolvedAvatarColor = $derived(
        chatId !== undefined && chatId !== ""
            ? (resolveChatUserColor(chatId, color, getMatrixClientForChatTint()) ?? defaultColor)
            : defaultColor,
    );

    let isMe = $derived(
        user.chatId === localUserStore.getChatId() || user.uuid === localUserStore.getLocalUser()?.uuid,
    );

    let userStatus = $derived(isMe ? availabilityStatusStore : availabilityStatus);

    function statusTokenKey(
        status: AvailabilityStatus | number | undefined,
    ): "available" | "away" | "busy" | "dnd" | "offline" {
        switch (status) {
            case AvailabilityStatus.ONLINE:
            case AvailabilityStatus.JITSI:
            case AvailabilityStatus.BBB:
            case AvailabilityStatus.LIVEKIT:
            case AvailabilityStatus.LISTENER:
                return "available";
            case AvailabilityStatus.BACK_IN_A_MOMENT:
            case AvailabilityStatus.SOUND_BLOCKED:
                return "away";
            case AvailabilityStatus.AWAY:
            case AvailabilityStatus.BUSY:
            case AvailabilityStatus.SPEAKER:
            case AvailabilityStatus.IDLE:
                return "busy";
            case AvailabilityStatus.DO_NOT_DISTURB:
            case AvailabilityStatus.SILENT:
                return "dnd";
            default:
                return "offline";
        }
    }

    let chunks = $derived(
        highlightWords({
            text: username.match(/\[\d*]/) ? username.substring(0, username.search(/\[\d*]/)) : username,
            query: $chatSearchBarValue,
        }),
    );

    let canSendMessage = $derived(chatId !== undefined && chatId !== "");
    let openingDirectChat = $derived(chatId !== undefined && $openingDirectChatIdsStore.has(chatId));

    function openWokaMenu() {
        const currentScene = gameManager.getCurrentGameScene();
        // The back only locates users of our own map: for anyone else, a LOCATE would get no answer.
        if (user.uuid == undefined || user.playUri !== currentScene.roomUrl) return;
        // Track the open woka menu action
        analyticsClient.trackAdminEvent("user.woka_menu.opened");

        const remotePlayerData = currentScene.getRemotePlayersRepository().getPlayerByUuid(user.uuid);
        if (remotePlayerData != undefined) {
            const remotePlayer = currentScene.MapPlayersByKey.get(remotePlayerData.userId);
            if (remotePlayer != undefined) {
                remotePlayer.activate();
                return;
            }
        }

        currentScene.connection?.emitAskPosition(
            user.uuid ?? "",
            user.playUri ?? "",
            AskPositionMessage_AskType.LOCATE,
        );
    }
</script>

<div class="flex flex-col px-2 pb-2 user">
    <div
        class="wa-chat-item {isAdmin
            ? 'admin'
            : 'user'} group/chatItem relative mb-[1px] text-md flex gap-2 flex-row items-center transition-colors hover:bg-(--k-hover) rounded-(--k-radius-inner) hover:!cursor-pointer px-2 py-2 cursor-pointer"
    >
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div
            class="relative shrink-0 wa-avatar {!$userStatus ? 'opacity-65' : ''} cursor-pointer"
            aria-hidden="true"
            onclick={(event) => {
                event.stopPropagation();
                openWokaMenu();
            }}
        >
            <Avatar compact {pictureStore} fallbackName={username || "?"} color={resolvedAvatarColor} />
        </div>
        <div
            class="k-focus-ring flex-auto min-w-0 rounded-(--k-radius-row) cursor-pointer"
            title={username}
            role="button"
            tabindex="0"
            onclick={(event) => {
                event.stopPropagation();
                openWokaMenu();
            }}
            onkeydown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    event.stopPropagation();
                    openWokaMenu();
                }
            }}
        >
            <div class="flex min-w-0 items-center h-4">
                <div
                    class="text-sm font-bold mb-0 flex min-w-0 items-center truncate {!$userStatus
                        ? 'text-(--k-fg-muted)'
                        : 'text-(--k-fg)'}"
                >
                    {#each chunks as chunk (chunk.key)}
                        <span class={chunk.match ? "text-(--k-accent)" : ""}>
                            {chunk.text}
                        </span>
                    {/each}
                    {#if username && username.match(/\[\d*]/)}
                        <span class="font-light text-xs text-(--k-fg-muted)">
                            #{username
                                .match(/\[\d*]/)
                                ?.join()
                                ?.replace("[", "")
                                ?.replace("]", "")}
                        </span>
                    {/if}
                    {#if isAdmin}
                        <span
                            class="text-xxs bg-(--k-accent) text-(--k-on-accent) rounded-sm px-1 py-0.5 ms-1 font-semibold"
                            title={$LL.chat.role.admin()}
                        >
                            {$LL.chat.role.adminShort()}
                        </span>
                    {/if}
                </div>
            </div>
            <div class="text-xs mb-0 font-condensed self-end mt-0.5">
                {#if isMe}
                    <span class="text-(--k-fg-muted)">{$LL.chat.you()}</span>
                {:else if $userStatus}
                    <span class="k-status-badge" data-status={statusTokenKey($userStatus)}>
                        <span class="k-status-dot" aria-hidden="true"></span>
                        {getStatusLabel($userStatus)}
                    </span>
                {:else}
                    <span class="text-(--k-fg-muted)">{$LL.chat.userList.disconnected()}</span>
                {/if}
            </div>
        </div>
        <div class="flex flex-wrap justify-start items-start content-start">
            <div>
                {#if !isMe && $userStatus != 0}
                    <UserActionButton {user} />
                {/if}
            </div>
            {#if !isMe && isMatrixChatEnabled}
                <Tooltip
                    text={openingDirectChat
                        ? ""
                        : canSendMessage
                          ? $LL.chat.userList.sendMessage()
                          : $LL.chat.remoteUserNotConnected()}
                >
                    <button
                        type="button"
                        class="hit-area-lg k-focus-ring k-press transition-colors hover:bg-(--k-hover) p-2 rounded-(--k-radius-inner) flex items-center justify-center m-0 aria-disabled:cursor-not-allowed {canSendMessage
                            ? 'text-(--k-fg)'
                            : 'text-(--k-fg-muted) opacity-60'}"
                        class:aspect-square={!openingDirectChat}
                        data-testId={`send-message-${user.username}`}
                        aria-disabled={!canSendMessage || openingDirectChat}
                        aria-busy={openingDirectChat}
                        aria-label={canSendMessage
                            ? $LL.chat.userList.sendMessage()
                            : $LL.chat.remoteUserNotConnected()}
                        onclick={(event) => {
                            event.stopPropagation();
                            // Focusable but not actionable: the tooltip (also shown on focus) says why.
                            if (!canSendMessage || openingDirectChat) return;
                            openDirectChatRoom(chatId, username).catch((error) => {
                                console.error("Error opening direct chat room:", error);
                                Sentry.captureException(error, {
                                    extra: {
                                        userId: user.uuid,
                                        chatId: chatId,
                                        playUri: user.playUri,
                                        username: user.username,
                                    },
                                });
                            });
                            analyticsClient.trackAdminEvent("chat.message_from_user_list_clicked");
                        }}
                    >
                        {#if openingDirectChat}
                            <IconLoader aria-hidden="true" class="animate-spin" font-size="16" />
                            <span class="text-xs ms-1">{$LL.chat.userList.openingDirectChat()}</span>
                        {:else}
                            <IconSend aria-hidden="true" font-size="16" />
                        {/if}
                    </button>
                </Tooltip>
            {/if}
        </div>
    </div>
</div>
