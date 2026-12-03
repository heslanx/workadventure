<script lang="ts">
    import { onMount } from "svelte";
    import { gameManager } from "../../../Phaser/Game/GameManager";
    import type { ChatUser } from "../../Connection/ChatConnection";
    import { LL } from "../../../../i18n/i18n-svelte";
    import { chatSearchBarValue, shownRoomListStore } from "../../Stores/ChatStore";
    import type { UserProviderMerger } from "../../UserProviderMerger/UserProviderMerger";
    import { inviteUserActivated } from "../../../Stores/MenuStore";
    import { analyticsClient } from "../../../Administration/AnalyticsClient";
    import GuestSubMenu from "../../../Components/Menu/GuestSubMenu.svelte";
    import Collapsible from "../../../Components/UI/Collapsible.svelte";
    import { showFloatingUi } from "../../../Utils/svelte-floatingui-show";
    import ChatHeader from "../ChatHeader.svelte";
    import UserList from "./UserList.svelte";
    import { IconShare } from "@wa-icons";

    interface Props {
        userProviderMerger: UserProviderMerger;
    }

    let { userProviderMerger }: Props = $props();

    const USERS_BY_ROOM_LIMITATION = 200;

    const gameScene = gameManager.getCurrentGameScene();
    const isMatrixChatEnabled = gameScene.room.isMatrixChatEnabled;

    onMount(() => {
        if ($shownRoomListStore.length === 0) shownRoomListStore.set([gameScene.roomUrl]);
    });

    function toggleRoomList(playUri: string) {
        const expanded = $shownRoomListStore;
        if (expanded.includes(playUri)) {
            shownRoomListStore.set(expanded.filter((uri) => uri !== playUri));
        } else {
            shownRoomListStore.set([...expanded, playUri]);
        }
    }

    let usersByRoom = $derived(userProviderMerger.usersByRoomStore);

    let roomsWithUsers = $derived(
        Array.from($usersByRoom.entries())
            .reduce(
                (roomsWithUsersAcc, [currentPlayUri, currentRoomWithUsers]) => {
                    let roomName =
                        currentRoomWithUsers.roomName ??
                        (currentPlayUri
                            ? new URL(currentPlayUri, window.location.href).pathname
                            : $LL.chat.userList.disconnected());

                    if (currentPlayUri === gameManager?.getCurrentGameScene()?.roomUrl)
                        roomName = $LL.chat.userList.isHere();

                    const mySpaceUserId = gameManager.getCurrentGameScene().connection?.getSpaceUserId();

                    const users = currentRoomWithUsers.users
                        .filter(({ username }) => {
                            return username
                                ? username.toLocaleLowerCase().includes($chatSearchBarValue.toLocaleLowerCase())
                                : false;
                        })
                        .sort((chatUserA: ChatUser, chatUserB: ChatUser) => {
                            if (chatUserA.spaceUserId === mySpaceUserId) return -1;
                            if (chatUserB.spaceUserId === mySpaceUserId) return 1;
                            return chatUserA.username?.localeCompare(chatUserB.username || "") || -1;
                        })
                        .slice(0, USERS_BY_ROOM_LIMITATION);

                    if (users.length > 0) roomsWithUsersAcc.push([currentPlayUri ?? "", roomName, users]);

                    return roomsWithUsersAcc;
                },
                [] as [string, string, ChatUser[]][],
            )
            .sort(([, aKey]: [string, string, ChatUser[]], [, bKey]: [string, string, ChatUser[]]) => {
                if (aKey === $LL.chat.userList.disconnected()) return 1;
                if (bKey === $LL.chat.userList.disconnected()) return -1;

                if (aKey === $LL.chat.userList.isHere()) return -1;
                if (bKey === $LL.chat.userList.isHere()) return 1;

                return aKey.localeCompare(bKey);
            }),
    );

    let inviteButtonElement: HTMLButtonElement | undefined = $state();
    let closeInviteFloatingUi: (() => void) | undefined = undefined;
    let isInviteMenuOpen = false;

    function toggleInviteMenu() {
        if (isInviteMenuOpen) {
            closeInviteFloatingUi?.();
            closeInviteFloatingUi = undefined;
            isInviteMenuOpen = false;
        } else if (inviteButtonElement) {
            analyticsClient.trackAdminEvent("invite.opened");
            closeInviteFloatingUi = showFloatingUi(
                inviteButtonElement,
                GuestSubMenu,
                {},
                { placement: "bottom" },
                12,
                true,
                true,
                () => {
                    isInviteMenuOpen = false;
                    closeInviteFloatingUi = undefined;
                },
            );
            isInviteMenuOpen = true;
        }
    }
</script>

<div class="flex flex-col h-full">
    <ChatHeader />
    <div class="flex-1 min-h-0 overflow-x-hidden overflow-y-auto k-scroll-y overscroll-contain">
        {#each roomsWithUsers as [playUri, roomName, userInRoom] (playUri)}
            <div class="users flex flex-col shrink-0 relative first:pt-[12px]">
                <Collapsible
                    open={$shownRoomListStore.includes(playUri)}
                    ontoggle={() => toggleRoomList(playUri)}
                    class="border-0 border-t border-solid border-(--k-border-subtle)"
                    triggerClass="px-3 rounded-none"
                    bodyClass="flex flex-col flex-1 h-fit"
                >
                    {#snippet trigger()}
                        <span
                            class="flex min-w-0 items-center gap-2 grow"
                            data-testid={roomName === $LL.chat.userList.isHere() ? "user-list-room-here" : undefined}
                        >
                            {#if roomName !== $LL.chat.userList.disconnected()}
                                <span
                                    class="bg-(--k-elevated) text-(--k-fg) min-w-[20px] h-5 px-1 text-sm font-semibold flex items-center justify-center rounded-sm shrink-0"
                                >
                                    {userInRoom.length}
                                </span>
                            {:else}
                                <span class="w-5 shrink-0" aria-hidden="true"></span>
                            {/if}
                            <span class="text-(--k-fg) text-sm font-bold tracking-widest uppercase truncate text-start">
                                {roomName}
                            </span>
                        </span>
                    {/snippet}
                    <UserList userList={userInRoom} {isMatrixChatEnabled} />
                </Collapsible>
            </div>
        {/each}
    </div>
    {#if $inviteUserActivated}
        <button
            bind:this={inviteButtonElement}
            class="k-focus-ring k-press flex min-h-11 items-center gap-2 px-3 py-2.5 mx-2 mt-2 mb-2 rounded-lg bg-(--k-elevated) hover:bg-(--k-hover) text-(--k-fg) text-sm font-medium transition-colors shrink-0"
            onclick={toggleInviteMenu}
            data-testid="user-list-invite-button"
        >
            <IconShare aria-hidden="true" font-size="18" />
            {$LL.menu.invite.share()}
        </button>
    {/if}
</div>
