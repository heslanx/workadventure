<script lang="ts">
    import { get } from "svelte/store";

    import { onDestroy, onMount, setContext } from "svelte";
    import type { Attachment } from "svelte/attachments";
    import { gameManager } from "../../Phaser/Game/GameManager";
    import { warningMessageStore } from "../../Stores/ErrorStore";
    import LL, { locale } from "../../../i18n/i18n-svelte";
    import Button from "../../Components/UI/Button.svelte";
    import Collapsible from "../../Components/UI/Collapsible.svelte";
    import EmptyState from "../../Components/UI/EmptyState.svelte";
    import { chatSearchBarValue, joignableRoom, navChat } from "../Stores/ChatStore";
    import { selectedRoomStore } from "../Stores/SelectRoomStore";
    import { isThreadPanelEnabledStore, selectedThreadStore } from "../Stores/SelectedThreadStore";
    import { folderPanelStore, roomSidePanelStore } from "../Stores/RoomSidePanelStore";
    import {
        hasChatRoomMembershipManagement,
        hasChatRoomModeration,
        hasChatRoomNotificationControl,
        hasChatRoomSettingsManagement,
        hasProximityChatSidePanel,
        type ChatConversation,
        type ChatRoom,
        type ChatRoomMembershipManagement,
        type ChatRoomModeration,
        type ChatRoomNotificationControl,
        type ChatRoomSettingsManagement,
        type ChatThread,
        type ProximityChatSidePanelRoom,
        type RoomFolder as ChatRoomFolder,
    } from "../Connection/ChatConnection";
    import { INITIAL_SIDEBAR_WIDTH, loginTokenErrorStore } from "../../Stores/ChatStore";
    import { userIsConnected } from "../../Stores/MenuStore";
    import ExternalComponents from "../../Components/ExternalModules/ExternalComponents.svelte";
    import { analyticsClient } from "../../Administration/AnalyticsClient";
    import { createUnreadConversationsStore, createUnreadSummaryStore } from "../Stores/UnreadMessagesCountStore";
    import { roomListWidthStore } from "../ChatSidebarWidthStore";
    import { chatConnectionFailureStore } from "../Stores/ChatConnectionFailureStore";
    import Room from "./Room/Room.svelte";
    import RoomTimeline from "./Room/RoomTimeline.svelte";
    import RoomInvitation from "./Room/RoomInvitation.svelte";
    import RoomSuggested from "./Room/RoomSuggested.svelte";
    import RoomListSkeleton from "./RoomListSkeleton.svelte";
    import ChatError from "./ChatError.svelte";
    import RoomFolder from "./RoomFolder.svelte";
    import CreateRoomOrFolderOption from "./Room/CreateRoomOrFolderOption.svelte";
    import ShowMore from "./ShowMore.svelte";
    import ChatHeader from "./ChatHeader.svelte";
    import CatchUpList from "./CatchUpList.svelte";
    import RequireConnection from "./requireConnection.svelte";
    import RefreshChat from "./RefreshChat.svelte";
    import RoomSidePanel from "./Room/RoomSidePanel.svelte";
    import FolderMembersPanel from "./Room/FolderMembersPanel.svelte";
    import {
        CHAT_TWO_COLUMN_LAYOUT_LIMIT,
        canDisplayRoomListAndTimeline,
        clampRoomListWidth,
        getRoomSidePanelPlacement,
        ROOM_LIST_DEFAULT_WIDTH,
        ROOM_LIST_MAX_WIDTH,
        ROOM_LIST_MIN_WIDTH,
        ROOM_ROW_PREVIEW_CONTEXT,
        shouldShowRoomSidePanelToggle,
        showsRoomRowPreview,
        threeColumnLayoutLimit,
    } from "./RoomListLayout";
    import ProximityRoomRow from "./Room/ProximityRoomRow.svelte";
    import UnreadCount from "./UnreadCount.svelte";
    import { rowUnreadCount } from "./showMoreUnread";
    import { rovingFocus } from "./roomRowKeyboard";
    import { sortByLastMessage } from "./sortByLastMessage";
    import { IconCloudLock, IconLoader, IconPlus, IconRefresh, IconX } from "@wa-icons";

    const markRovingTrigger: Attachment<HTMLElement> = (node) => {
        const button = node.closest("button");
        if (!button) return;
        button.setAttribute("data-room-row-button", "");
        button.parentElement?.setAttribute("data-roving-row", "");
    };

    interface Props {
        sideBarWidth?: number;
    }

    let { sideBarWidth = INITIAL_SIDEBAR_WIDTH }: Props = $props();

    const gameScene = gameManager.getCurrentGameScene();
    /** Same condition as opening the user list from the chat header. */
    const showDirectMessageUserListButton =
        gameScene.room.isChatOnlineListEnabled || gameScene.room.isChatDisconnectedListEnabled;

    const proximityChatRoomManager = gameScene.proximityChatRoomManager;
    const proximityRooms = proximityChatRoomManager.roomsStore;
    const parentZoneRooms = proximityChatRoomManager.parentZoneRoomsStore;
    const chat = gameManager.chatConnection;
    const shouldRetrySendingEvents = chat.shouldRetrySendingEvents;

    const chatConnectionStatus = chat.connectionStatus;
    const formatOutageTime = (date: Date) => date.toLocaleTimeString($locale, { hour: "2-digit", minute: "2-digit" });
    // The last outage, once it is over: kept until dismissed so a recovered failure is not forgotten.
    let recoveredOutage = $derived(
        $chatConnectionFailureStore?.recoveredAt && $chatConnectionStatus === "ONLINE"
            ? {
                  from: formatOutageTime($chatConnectionFailureStore.failedAt),
                  to: formatOutageTime($chatConnectionFailureStore.recoveredAt),
              }
            : undefined,
    );
    // Once the list has been shown, a reconnection (network blip, laptop waking up) keeps it on screen under a
    // banner instead of swapping every room for a loading skeleton.
    let hasBeenOnline = $state(false);
    $effect(() => {
        if ($chatConnectionStatus === "ONLINE") hasBeenOnline = true;
    });
    let isReconnecting = $derived($chatConnectionStatus === "CONNECTING" && hasBeenOnline);

    let directRooms = chat.directRooms;
    let rooms = chat.rooms;
    let roomInvitations = chat.invitations;
    let roomFolders = chat.folders;
    const directRoomsUnreadSummary = createUnreadSummaryStore(directRooms);
    const roomsUnreadSummary = createUnreadSummaryStore(rooms);
    const unreadConversations = createUnreadConversationsStore(chat, proximityRooms);

    let displayDirectRooms = $state(false);
    let displayRooms = $state(false);
    let displayRoomInvitations = $state(false);

    onMount(() => {
        expandOrCollapseRoomsIfEmpty();
    });

    const directRoomsUnsubscriber = directRooms.subscribe((directRooms) =>
        openDirectRoomsIfCollapsedBeforeNewRoom(directRooms),
    );
    const roomsUnsubscriber = rooms.subscribe((rooms) => openRoomsIfCollapsedBeforeNewRoom(rooms));
    const roomInvitationsUnsubscriber = roomInvitations.subscribe((roomInvitations) =>
        openRoomInvitationsIfCollapsedBeforeNewRoom(roomInvitations),
    );

    onDestroy(() => {
        directRoomsUnsubscriber();
        roomsUnsubscriber();
        roomInvitationsUnsubscriber();
        isThreadPanelEnabledStore.set(false);
    });

    // A failure reaches the caller, which tells the member: logging it here would leave the button doing nothing.
    async function initChatConnectionEncryption() {
        try {
            await chat.initEndToEndEncryption();
        } finally {
            analyticsClient.trackAdminEvent("chat.matrix_encryption_configuration.started");
        }
    }

    const isEncryptionRequiredAndNotSet = chat.isEncryptionRequiredAndNotSet;
    const isGuest = chat.isGuest;

    function openRoomsIfCollapsedBeforeNewRoom(rooms: ChatRoom[]) {
        if (rooms.length !== 0 && displayRooms === false) {
            displayRooms = true;
        }
    }

    function openDirectRoomsIfCollapsedBeforeNewRoom(directRooms: ChatRoom[]) {
        if (directRooms.length !== 0 && displayDirectRooms === false) {
            displayDirectRooms = true;
        }
    }

    function openRoomInvitationsIfCollapsedBeforeNewRoom(roomInvitations: ChatRoom[]) {
        if (roomInvitations.length !== 0 && displayRoomInvitations === false) {
            displayRoomInvitations = true;
        }
    }

    function expandOrCollapseRoomsIfEmpty() {
        displayDirectRooms = $directRooms.length > 0;
        displayRooms = $rooms.length > 0;
        displayRoomInvitations = $roomInvitations.length > 0;
    }

    function toggleDisplayDirectRooms() {
        displayDirectRooms = !displayDirectRooms;
    }

    function toggleDisplayRooms() {
        displayRooms = !displayRooms;
    }

    function clearRoomSearch() {
        joignableRoom.set([]);
        chatSearchBarValue.set("");
    }

    function isThreadConversation(conversation: ChatConversation | undefined): conversation is ChatThread {
        return conversation?.conversationKind === "thread";
    }

    function getRoomWithSidePanel(
        conversation: ChatConversation | undefined,
    ):
        | (ChatRoom &
              ChatRoomMembershipManagement &
              ChatRoomModeration &
              ChatRoomNotificationControl &
              ChatRoomSettingsManagement)
        | ProximityChatSidePanelRoom
        | undefined {
        if (hasProximityChatSidePanel(conversation)) {
            return conversation;
        }

        if (
            hasChatRoomMembershipManagement(conversation) &&
            hasChatRoomModeration(conversation) &&
            hasChatRoomNotificationControl(conversation) &&
            hasChatRoomSettingsManagement(conversation)
        ) {
            return conversation;
        }

        return undefined;
    }

    let directRoomsByLastMessage = $derived(sortByLastMessage($directRooms));
    let filteredDirectRoom = $derived(
        $directRoomsByLastMessage.filter(({ name }) =>
            get(name).toLocaleLowerCase().includes($chatSearchBarValue.toLocaleLowerCase()),
        ),
    );
    let roomsByLastMessage = $derived(sortByLastMessage($rooms));
    let filteredRooms = $derived(
        $roomsByLastMessage.filter(({ name }) =>
            get(name).toLocaleLowerCase().includes($chatSearchBarValue.toLocaleLowerCase()),
        ),
    );
    let filteredRoomInvitations = $derived(
        $roomInvitations
            .filter(({ name }) => get(name).toLocaleLowerCase().includes($chatSearchBarValue.toLocaleLowerCase()))
            .sort((a, b) => (a.lastMessageTimestamp > b.lastMessageTimestamp ? -1 : 1)),
    );

    // ponytail: get() does not track the folders, so one that loads its rooms mid-search only counts at the next keystroke.
    function folderHasSearchMatch(folder: ChatRoomFolder, search: string): boolean {
        return (
            get(folder.rooms).some(({ name }) => get(name).toLocaleLowerCase().includes(search)) ||
            get(folder.folders).some((subFolder) => folderHasSearchMatch(subFolder, search))
        );
    }

    let isSearching = $derived($chatSearchBarValue.trim() !== "");
    let hasNoSearchResult = $derived(
        isSearching &&
            filteredDirectRoom.length === 0 &&
            filteredRooms.length === 0 &&
            filteredRoomInvitations.length === 0 &&
            $joignableRoom.length === 0 &&
            !$roomFolders.some((folder) => folderHasSearchMatch(folder, $chatSearchBarValue.toLocaleLowerCase())),
    );

    let displayTwoColumnLayout = $derived(
        canDisplayRoomListAndTimeline({
            minimumTwoColumnWidth: CHAT_TWO_COLUMN_LAYOUT_LIMIT,
            sideBarWidth,
        }),
    );
    let displayThreeColumnLayout = $derived(sideBarWidth >= threeColumnLayoutLimit($roomListWidthStore));
    let roomListBesideConversation = $derived(displayTwoColumnLayout && $navChat.key === "chat");
    let showRoomRowPreview = $derived(
        showsRoomRowPreview({
            besideConversation: displayTwoColumnLayout,
            roomListWidth: $roomListWidthStore,
            sideBarWidth,
        }),
    );
    setContext(ROOM_ROW_PREVIEW_CONTEXT, {
        get shown() {
            return showRoomRowPreview;
        },
    });

    const isRTL = document.documentElement.dir === "rtl";
    const ROOM_LIST_KEYBOARD_STEP = 20;

    function startRoomListResize(event: PointerEvent) {
        const handle = event.currentTarget as HTMLElement;
        const startX = event.clientX;
        const startWidth = $roomListWidthStore;
        handle.setPointerCapture(event.pointerId);
        const onMove = (moveEvent: PointerEvent) => {
            const diff = moveEvent.clientX - startX;
            roomListWidthStore.set(clampRoomListWidth(isRTL ? startWidth - diff : startWidth + diff));
        };
        const onEnd = () => {
            handle.removeEventListener("pointermove", onMove);
            handle.removeEventListener("pointerup", onEnd);
            handle.removeEventListener("pointercancel", onEnd);
        };
        handle.addEventListener("pointermove", onMove);
        handle.addEventListener("pointerup", onEnd);
        handle.addEventListener("pointercancel", onEnd);
    }

    function resizeRoomListWithKeyboard(event: KeyboardEvent) {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
            return;
        }
        // The arrow follows the handle on screen: it moves left in RTL, where the list sits on the right.
        const grows = (event.key === "ArrowRight") !== isRTL;
        roomListWidthStore.set(
            clampRoomListWidth($roomListWidthStore + (grows ? ROOM_LIST_KEYBOARD_STEP : -ROOM_LIST_KEYBOARD_STEP)),
        );
        event.preventDefault();
    }
    let selectedRoomWithSidePanel = $derived(getRoomWithSidePanel($selectedRoomStore));
    let hasSelectedRoomWithSidePanel = $derived(selectedRoomWithSidePanel !== undefined);
    let showRoomSidePanelToggle = $derived(shouldShowRoomSidePanelToggle(hasSelectedRoomWithSidePanel));
    let roomSidePanelPlacement = $derived(
        getRoomSidePanelPlacement({
            canDisplayThirdColumn: displayThreeColumnLayout,
            hasCompatibleRoom: hasSelectedRoomWithSidePanel,
            isOpen: $roomSidePanelStore.isOpen,
        }),
    );
    let showRoomSidePanelInThirdColumn = $derived(roomSidePanelPlacement === "third-column");
    let showRoomSidePanelAsOverlay = $derived(roomSidePanelPlacement === "overlay");
    $effect(() => {
        isThreadPanelEnabledStore.set(hasSelectedRoomWithSidePanel);
    });
    $effect(() => {
        if (!displayThreeColumnLayout || !isThreadConversation($selectedRoomStore)) {
            return;
        }
        const selectedThread = $selectedRoomStore;
        selectedRoomStore.set(selectedThread.parentRoom);
        selectedThreadStore.set(selectedThread);
    });
    $effect(() => {
        if (hasSelectedRoomWithSidePanel || !$selectedThreadStore) {
            return;
        }
        selectedRoomStore.set($selectedThreadStore);
        selectedThreadStore.clear();
    });
    let roomListGridClass = $derived(
        showRoomSidePanelInThirdColumn
            ? ""
            : roomListBesideConversation
              ? "grid-cols-[auto_minmax(0,1fr)]"
              : "grid-cols-[1fr]",
    );
</script>

<div
    class="relative overflow-auto k-scroll-y overscroll-contain h-full grid grid-rows-[1fr_auto] {roomListGridClass}"
    style={showRoomSidePanelInThirdColumn
        ? `grid-template-columns: ${$roomListWidthStore}px minmax(0, 1fr) 360px`
        : undefined}
>
    {#if ($selectedRoomStore === undefined && $folderPanelStore === undefined) || displayTwoColumnLayout}
        <div
            class="w-full flex flex-col border border-solid border-y-0 border-l-0 border-(--k-border-subtle) relative overflow-y-auto k-scroll-y overscroll-contain overflow-x-none"
            use:rovingFocus={{ items: "[data-room-row-button]" }}
            style={displayTwoColumnLayout ? `width:${$roomListWidthStore}px ;flex : 0 0 auto` : ``}
        >
            {#if $shouldRetrySendingEvents}
                <RefreshChat />
            {/if}
            <ChatHeader />
            <div
                class="relative pt-2 {$isEncryptionRequiredAndNotSet === true && $isGuest === false
                    ? ' h-[calc(100%-2rem)]'
                    : 'h-full'}"
            >
                {#if $chatConnectionStatus === "ON_ERROR" && $userIsConnected && !$loginTokenErrorStore}
                    <ChatError />
                {/if}
                {#if recoveredOutage}
                    <div
                        class="mx-2 mb-2 flex items-start gap-2 rounded border border-solid border-(--k-border) bg-(--k-elevated) px-3 py-2 text-xs text-(--k-fg)"
                        role="status"
                        data-testid="chatConnectionRecovered"
                    >
                        <p class="m-0 grow">{$LL.chat.connectionRecovered(recoveredOutage)}</p>
                        <button
                            type="button"
                            class="hit-area-lg k-focus-ring m-0 -my-1.5 -me-2 p-1.5 shrink-0 rounded bg-transparent text-(--k-fg-muted) hover:text-(--k-fg) hover:bg-(--k-hover) cursor-pointer transition-colors"
                            aria-label={$LL.chat.connectionRecoveredDismiss()}
                            onclick={() => chatConnectionFailureStore.dismiss()}
                        >
                            <IconX aria-hidden="true" font-size="14" />
                        </button>
                    </div>
                {/if}

                {#if !$userIsConnected && gameManager.getCurrentGameScene().room.isMatrixChatEnabled}
                    <RequireConnection />
                {:else if $loginTokenErrorStore}
                    <RequireConnection>
                        {#snippet emoji()}
                            <IconRefresh aria-hidden="true" font-size="50" />
                        {/snippet}
                        {#snippet title()}
                            {$LL.chat.loginTokenError()}
                        {/snippet}
                        {#snippet buttonLabel()}
                            {$LL.chat.reconnect()}
                        {/snippet}
                    </RequireConnection>
                {/if}

                {#if $proximityRooms.length > 0}
                    <div
                        class="px-2 py-3 border border-solid border-x-0 border-t border-y-0 border-b-0 border-(--k-border-subtle)"
                    >
                        <div class="flex flex-col">
                            <ShowMore
                                items={$proximityRooms}
                                maxNumber={8}
                                idKey="id"
                                showNothingToDisplayMessage={false}
                                getUnreadCount={(room) =>
                                    rowUnreadCount(room.hasUnreadMessages, room.unreadMessagesCount)}
                            >
                                {#snippet children({ item: room })}
                                    <ProximityRoomRow {room} isParentZone={$parentZoneRooms.includes(room)} />
                                {/snippet}
                            </ShowMore>
                        </div>
                    </div>
                {/if}
                <!-- Where the conversations will be: under the bubble, which does not wait for the chat server. -->
                {#if $chatConnectionStatus === "CONNECTING" && $userIsConnected && !isReconnecting}
                    <RoomListSkeleton />
                {/if}
                {#if isReconnecting}
                    <div
                        class="mx-2 mb-2 flex items-center gap-2 rounded border border-solid border-warning-900/50 bg-warning-900/20 px-3 py-2 text-xs text-(--k-fg)"
                        role="status"
                        data-testid="chatReconnecting"
                    >
                        <IconLoader aria-hidden="true" class="animate-spin shrink-0" font-size="14" />
                        {$LL.chat.reconnecting()}
                    </div>
                {/if}
                {#if $chatConnectionStatus === "ONLINE" || isReconnecting}
                    {#if hasNoSearchResult}
                        <EmptyState
                            size="sm"
                            dataTestId="chatSearchNoResult"
                            description={$LL.chat.searchNoResult({ search: $chatSearchBarValue.trim() })}
                        />
                    {/if}
                    {#if $joignableRoom.length > 0 && $chatSearchBarValue.trim() !== ""}
                        <p
                            class="px-3 py-1 m-0 text-xs font-bold uppercase text-(--k-fg-muted)"
                            data-testid="chatJoinableRoomsTitle"
                        >
                            {$LL.chat.joinableRooms()} · {$joignableRoom.length}
                        </p>
                        <div class="flex flex-col">
                            {#each $joignableRoom as room (room.id)}
                                <RoomSuggested
                                    roomInformation={room}
                                    highlight={$chatSearchBarValue}
                                    onJoined={clearRoomSearch}
                                />
                            {/each}
                        </div>
                    {/if}
                    {#if filteredRoomInvitations.length > 0}
                        <Collapsible
                            bind:open={displayRoomInvitations}
                            class="border-0 border-t border-solid border-(--k-border-subtle)"
                            triggerClass="px-3 rounded-none"
                            bodyClass="flex flex-col overflow-auto k-scroll-y overscroll-contain px-2 pb-2"
                        >
                            {#snippet trigger()}
                                <span
                                    {@attach markRovingTrigger}
                                    class="text-(--k-fg) text-sm font-bold tracking-widest uppercase truncate text-start"
                                >
                                    {$LL.chat.invitations()} · {filteredRoomInvitations.length}
                                </span>
                            {/snippet}
                            <ShowMore items={filteredRoomInvitations} maxNumber={8} idKey="id">
                                {#snippet children({ item: room })}
                                    <RoomInvitation {room} />
                                {/snippet}
                            </ShowMore>
                        </Collapsible>
                    {/if}

                    <Collapsible
                        bind:open={displayDirectRooms}
                        class="border-0 border-t border-solid border-(--k-border-subtle)"
                        triggerClass="px-3 rounded-none"
                        bodyClass="flex flex-col px-2 pb-2"
                    >
                        {#snippet trigger()}
                            <span
                                {@attach markRovingTrigger}
                                class="text-(--k-fg) text-sm font-bold tracking-widest uppercase truncate text-start"
                            >
                                {$LL.chat.people()}
                            </span>
                        {/snippet}
                        {#snippet headerExtra()}
                            {#if !displayDirectRooms && $directRoomsUnreadSummary.count > 0}
                                <!-- The count is a door: it opens the section that holds the unread conversations. -->
                                <button
                                    type="button"
                                    class="hit-area-lg k-focus-ring m-0 p-1 flex items-center bg-transparent border-0 rounded cursor-pointer hover:bg-(--k-hover)"
                                    aria-label={$LL.chat.a11y.showUnreadConversations()}
                                    title={$LL.chat.a11y.showUnreadConversations()}
                                    onclick={toggleDisplayDirectRooms}
                                >
                                    <UnreadCount
                                        count={$directRoomsUnreadSummary.count}
                                        variant={$directRoomsUnreadSummary.muted ? "muted" : "default"}
                                        size="sm"
                                    />
                                </button>
                            {/if}
                            {#if showDirectMessageUserListButton}
                                <button
                                    type="button"
                                    data-testid="directMessageOpenUserList"
                                    class="hit-area-lg k-focus-ring me-1 p-1 rounded aspect-square flex items-center justify-center text-(--k-fg) hover:bg-(--k-hover) shrink-0 m-0 transition-colors"
                                    aria-label={$LL.chat.users()}
                                    title={$LL.chat.users()}
                                    onclick={(event) => {
                                        event.stopPropagation();
                                        navChat.switchToUserList();
                                    }}
                                >
                                    <IconPlus aria-hidden="true" />
                                </button>
                            {/if}
                        {/snippet}
                        <ShowMore
                            items={filteredDirectRoom}
                            maxNumber={8}
                            idKey="id"
                            showNothingToDisplayMessage={!isSearching}
                            emptyMessage={$LL.chat.directMessagesEmpty()}
                            getUnreadCount={(room) =>
                                rowUnreadCount(room.hasUnreadMessages, room.unreadNotificationCount)}
                        >
                            {#snippet children({ item: room })}
                                <Room {room} />
                            {/snippet}
                        </ShowMore>
                    </Collapsible>

                    <Collapsible
                        bind:open={displayRooms}
                        class="border-0 border-t border-solid border-(--k-border-subtle)"
                        triggerClass="px-3 rounded-none"
                        bodyClass="px-2 pb-2"
                    >
                        {#snippet trigger()}
                            <span
                                {@attach markRovingTrigger}
                                data-testid="roomAccordeon"
                                class="text-(--k-fg) text-sm font-bold tracking-widest uppercase truncate text-start"
                            >
                                {$LL.chat.rooms()}
                            </span>
                        {/snippet}
                        {#snippet headerExtra()}
                            {#if !displayRooms && $roomsUnreadSummary.count > 0}
                                <!-- The count is a door: it opens the section that holds the unread conversations. -->
                                <button
                                    type="button"
                                    class="hit-area-lg k-focus-ring m-0 p-1 flex items-center bg-transparent border-0 rounded cursor-pointer hover:bg-(--k-hover)"
                                    aria-label={$LL.chat.a11y.showUnreadConversations()}
                                    title={$LL.chat.a11y.showUnreadConversations()}
                                    onclick={toggleDisplayRooms}
                                >
                                    <UnreadCount
                                        count={$roomsUnreadSummary.count}
                                        variant={$roomsUnreadSummary.muted ? "muted" : "default"}
                                        size="sm"
                                    />
                                </button>
                            {/if}
                            <div class="me-1">
                                <CreateRoomOrFolderOption parentID={undefined} parentName="" folder={undefined} />
                            </div>
                        {/snippet}
                        <ShowMore
                            items={filteredRooms}
                            maxNumber={8}
                            idKey="id"
                            showNothingToDisplayMessage={!isSearching}
                            emptyMessage={$LL.chat.roomsEmpty()}
                            getUnreadCount={(room) =>
                                rowUnreadCount(room.hasUnreadMessages, room.unreadNotificationCount)}
                        >
                            {#snippet children({ item: room })}
                                <Room {room} />
                            {/snippet}
                        </ShowMore>
                    </Collapsible>
                    <!--roomBySpace-->
                    {#each Array.from($roomFolders.values()) as rootRoomFolder (rootRoomFolder.id)}
                        <RoomFolder folder={rootRoomFolder} rootFolder={true} />
                    {/each}
                {/if}
            </div>
        </div>
    {/if}
    {#if $selectedRoomStore !== undefined}
        <div class="relative overflow-y-auto k-scroll-y overscroll-contain min-w-0">
            {#key $selectedRoomStore.id}
                <RoomTimeline
                    room={$selectedRoomStore}
                    {showRoomSidePanelToggle}
                    roomListVisible={displayTwoColumnLayout && $navChat.key === "chat"}
                />
            {/key}
            {#if showRoomSidePanelAsOverlay && selectedRoomWithSidePanel}
                <div
                    class="absolute inset-y-0 end-0 z-10 w-[360px] max-w-full overflow-y-auto k-scroll-y overscroll-contain border border-solid border-y-0 border-e-0 border-(--k-border-subtle) bg-(--k-chrome) shadow-lg"
                >
                    <RoomSidePanel room={selectedRoomWithSidePanel} showCloseButton closeOnTimelineFocus />
                </div>
            {/if}
        </div>
    {:else if $folderPanelStore !== undefined}
        <div class="relative overflow-y-auto k-scroll-y overscroll-contain min-w-0">
            {#key $folderPanelStore.id}
                <FolderMembersPanel folder={$folderPanelStore} />
            {/key}
        </div>
    {:else if displayTwoColumnLayout}
        <CatchUpList conversations={$unreadConversations} />
    {/if}

    {#if roomListBesideConversation}
        <!-- A focusable separator is the WAI-ARIA window splitter pattern, which Svelte's a11y rules don't know. -->
        <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
        <div
            class="group absolute top-0 bottom-0 z-20 w-3 -ms-1.5 flex items-center justify-center cursor-col-resize touch-none select-none focus-visible:outline-none"
            style="inset-inline-start: {$roomListWidthStore}px"
            role="separator"
            tabindex="0"
            aria-orientation="vertical"
            aria-label={$LL.chat.resizeRoomList()}
            aria-valuenow={$roomListWidthStore}
            aria-valuemin={ROOM_LIST_MIN_WIDTH}
            aria-valuemax={ROOM_LIST_MAX_WIDTH}
            data-testid="roomListResizeHandle"
            onpointerdown={startRoomListResize}
            ondblclick={() => roomListWidthStore.set(ROOM_LIST_DEFAULT_WIDTH)}
            onkeydown={resizeRoomListWithKeyboard}
        >
            <!-- hit-area-lg: a 44px pointer target around the 4px bar, only in its own height so the header stays clear. -->
            <span
                class="hit-area-lg w-1 h-32 rounded bg-white/20 transition-colors group-hover:bg-white group-focus-visible:bg-(--k-accent)"
            ></span>
        </div>
    {/if}

    {#if showRoomSidePanelInThirdColumn && selectedRoomWithSidePanel}
        <div
            class="overflow-y-auto k-scroll-y overscroll-contain min-w-0 border border-solid border-y-0 border-r-0 border-(--k-border-subtle)"
        >
            <RoomSidePanel room={selectedRoomWithSidePanel} />
        </div>
    {/if}

    <div class="w-full flex flex-col col-span-full h-fit">
        <ExternalComponents zone="chatBand" />
        {#if $isEncryptionRequiredAndNotSet === true && $isGuest === false}
            <div
                class="w-full h-8 flex items-center gap-2 ps-3 pe-2 border-0 border-t border-solid border-white/10 bg-white/5 text-white"
                role="status"
            >
                <IconCloudLock aria-hidden="true" class="text-white/70 shrink-0" font-size="16" />
                <span class="grow min-w-0 text-sm text-white/85">{$LL.chat.e2ee.encryptionNotConfigured()}</span>
                <Button
                    variant="light"
                    appearance="border"
                    size="xs"
                    class="h-6 !py-0 !px-2 shrink-0"
                    dataTestId="restoreEncryptionButton"
                    onclick={(event: MouseEvent) => {
                        event.stopPropagation();
                        initChatConnectionEncryption().catch((error) => {
                            console.error("Failed to initialize chat encryption", error);
                            warningMessageStore.addWarningMessage($LL.chat.e2ee.configureFailed(), {
                                closable: true,
                            });
                        });
                    }}
                >
                    {$LL.chat.e2ee.configure()}
                </Button>
            </div>
        {/if}
    </div>
</div>
