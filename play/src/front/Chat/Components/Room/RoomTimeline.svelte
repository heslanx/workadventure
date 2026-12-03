<script lang="ts">
    import { onDestroy, onMount, tick, untrack } from "svelte";
    import { get, readable } from "svelte/store";
    import { defaultColor } from "@workadventure/shared-utils";
    import { getChatInteraction } from "../../ChatInteractionContext";
    import { gameManager } from "../../../Phaser/Game/GameManager";
    import {
        hasProximityChatSidePanel,
        type ChatConversation,
        type ChatRoom,
        type ChatThreadSummary,
    } from "../../Connection/ChatConnection";
    import getCloseImg from "../../images/get-close.png";
    import { shouldRestoreChatStateStore } from "../../Stores/ChatStore";
    import { selectedRoomStore } from "../../Stores/SelectRoomStore";
    import { hideActionBarStoreBecauseOfChatBar } from "../../ChatSidebarWidthStore";
    import {
        roomSidePanelStore,
        type RoomSidePanelSection,
        type RoomTimelineFocusRequest,
    } from "../../Stores/RoomSidePanelStore";
    import { getMatrixSecurity } from "../../Connection/Matrix/getMatrixSecurity";
    import { localUserStore } from "../../../Connection/LocalUserStore";
    import { ProximityChatRoom } from "../../Connection/Proximity/ProximityChatRoom";
    import LL from "../../../../i18n/i18n-svelte";
    import { createUnreadElsewhereStore, getUnreadConversationsElsewhere } from "../../Stores/UnreadMessagesCountStore";
    import { showFloatingUi } from "../../../Utils/svelte-floatingui-show";
    import { isReducedMotion } from "../../../Utils/reducedMotion";
    import UnreadConversationsPopover from "../UnreadConversationsPopover.svelte";
    import UnreadCount from "../UnreadCount.svelte";
    import { hasPendingMentionElsewhere } from "../../Stores/ChatMessageBannerStore";
    import Button from "../../../Components/UI/Button.svelte";
    import EmptyState from "../../../Components/UI/EmptyState.svelte";
    import Avatar from "../Avatar.svelte";
    import RefreshChat from "../RefreshChat.svelte";
    import ChatMessageBanner from "./ChatMessageBanner.svelte";
    import ConversationSubtitle from "./ConversationSubtitle.svelte";
    import Message from "./Message.svelte";
    import MessageInputBar from "./MessageInputBar.svelte";
    import MessageSystem from "./MessageSystem.svelte";
    import PollCard from "./PollCard.svelte";
    import QuestionCard from "./QuestionCard.svelte";
    import TypingUsers from "./TypingUsers.svelte";
    import EnteredZoneBanner from "./EnteredZoneBanner.svelte";
    import RoomTimelineLoading from "./RoomTimelineLoading.svelte";
    import { shouldReserveFloatingCloseButtonSpace, shouldShowBackToRoomList } from "./RoomTimelineHeaderLayout";
    import { countIncomingMessagesAfter, findFirstUnreadKey, isReadMarkerLoaded } from "./RoomTimelineNewMessages";
    import {
        buildRenderItems,
        reuseUnchangedRenderItems,
        type RoomTimelineRenderItem,
    } from "./RoomTimelineRenderItems";
    import {
        adjustWindowSizeOnItemsChange,
        computeTimelineWindow,
        TIMELINE_WINDOW_INITIAL_SIZE,
        TIMELINE_WINDOW_STEP,
        windowSizeForTargetIndex,
    } from "./RoomTimelineWindow";
    import {
        IconArrowDown,
        IconChevronLeft,
        IconChevronRight,
        IconLoader,
        IconMailBox,
        IconInfoCircle,
    } from "@wa-icons";

    const { reply: selectedChatMessageToReply, timelineFocus: roomTimelineFocusStore, compact } = getChatInteraction();

    interface Props {
        room: ChatConversation;
        backAction?: () => void;
        backButtonTestId?: string;
        timelineTestId?: string;
        showRoomSidePanelToggle?: boolean;
        compactHeader?: boolean;
        /** True when the room list is displayed next to this timeline (two-column layout). */
        roomListVisible?: boolean;
    }

    let {
        room,
        backAction = undefined,
        backButtonTestId = "chatBackward",
        timelineTestId = "roomTimeline",
        showRoomSidePanelToggle = false,
        compactHeader = false,
        roomListVisible = false,
    }: Props = $props();

    const chatConnection = gameManager.chatConnection;
    const shouldRetrySendingEvents = chatConnection.shouldRetrySendingEvents;
    let myChatID = localUserStore.getChatId();

    const AUTO_SCROLL_THRESHOLD_PX = 20;
    /** The jump button is 32 px tall and sits 12 px above the input: below this, it covers the header. */
    const JUMP_BUTTON_MIN_LIST_HEIGHT_PX = 48;
    /** Room left above the "New messages" line when a room opens on it. */
    const UNREAD_DIVIDER_TOP_MARGIN_PX = 8;
    /** No scroll event for this long means our own smooth animation has landed. */
    const PROGRAMMATIC_SCROLL_SETTLE_MS = 150;
    /** Release the anchor once the content has stopped resizing for this long. */
    const ANCHOR_IDLE_RELEASE_MS = 400;
    /** Absolute cap, so a pathological stream of resizes cannot hold the anchor forever. */
    const ANCHOR_MAX_HOLD_MS = 3000;
    /** Paginate while the topmost visible message is within this many items of the start. */
    const PAGINATION_TRIGGER_ITEM_INDEX = 10;

    type ProgrammaticScrollKind = "pin-bottom" | "resync";
    type ScrollAnchor = { element: HTMLLIElement; offset: number };

    let messageListRef: HTMLDivElement | undefined = $state();
    /** Sticky-bottom intent. Only real user scrolls and explicit pin/unpin calls write this. */
    let autoScroll = $state(true);
    let loadingMessagePromise: Promise<void> | undefined = $state();
    let shouldDisplayLoader = $state(false);
    let messageInputBarRef: MessageInputBar | undefined = $state();
    let lastTimelineFocusSequence = $state(0);
    let initialMessagesLoaded = $state(false);
    /** The open or its retry has placed the list (bottom, "New messages" line, focused message): no receipt before. */
    let positionedOnOpen = $state(false);
    /** The room opened but its history did not come: the list is empty for that reason, not because the room is. */
    let historyLoadFailed = $state(false);
    // Some messages are on screen but an earlier page could not be fetched: said at the top of the list, with a
    // retry, and no automatic one (scrolling would hit the same failure over and over).
    let olderLoadFailed = $state(false);
    /** Messages from others that arrived while the user was reading history (autoScroll off). */
    let newMessagesCount = $state(0);
    /** Screen-reader line for the latest message from someone else; history pages are never announced. */
    let incomingMessageAnnouncement: { key: string; text: string } | undefined = $state(undefined);
    /** More than a screen above the bottom: worth offering a way back even with nothing new. */
    let farFromBottom = $state(false);
    /** Height of the visible list: the applications panel can squeeze it down to nothing. */
    let messageListHeight = $state(0);

    // Imperative, deliberately not $state: read and written from DOM handlers, never from the template.
    let scrollTimer: ReturnType<typeof setTimeout> | undefined;
    let programmaticScrollKind: ProgrammaticScrollKind | undefined;
    let programmaticScrollSettleTimer: ReturnType<typeof setTimeout> | undefined;
    let scrollAnchor: ScrollAnchor | undefined;
    let anchorIdleReleaseTimer: ReturnType<typeof setTimeout> | undefined;
    let anchorHardReleaseTimer: ReturnType<typeof setTimeout> | undefined;
    let lastSeenLastItemKey: string | undefined;
    let focusing: { sequence: number; done: Promise<boolean> } | undefined;
    let contentResizeObserver: ResizeObserver | undefined;
    const observedItems = new WeakSet<Element>();

    const gameScene = gameManager.getCurrentGameScene();
    const chatRoomsEnableInAdmin = gameScene.room.isChatEnabled;
    const direction = document.documentElement.getAttribute("dir") || "ltr";

    function isChatRoom(conversation: ChatConversation): conversation is ChatRoom {
        return conversation.conversationKind === "room";
    }

    const emptyThreadSummaries = readable<readonly ChatThreadSummary[]>([]);
    const emptyUnreadQuestionCount = readable(0);

    let unreadElsewhereButton: HTMLButtonElement | undefined = $state();
    let closeUnreadConversations: (() => void) | undefined = $state();

    function hideUnreadConversations(): void {
        const close = closeUnreadConversations;
        closeUnreadConversations = undefined;
        close?.();
    }

    function toggleUnreadConversations(): void {
        if (closeUnreadConversations !== undefined) {
            hideUnreadConversations();
            return;
        }
        if (!unreadElsewhereButton) {
            return;
        }
        closeUnreadConversations = showFloatingUi(
            unreadElsewhereButton,
            UnreadConversationsPopover,
            {
                conversations: getUnreadConversationsElsewhere(
                    chatConnection,
                    get(gameScene.proximityChatRoomManager.roomsStore),
                    room,
                ),
                onSelect: hideUnreadConversations,
            },
            { placement: direction === "rtl" ? "bottom-end" : "bottom-start" },
            6,
            false,
            true,
            () => {
                closeUnreadConversations = undefined;
            },
        );
    }

    // The popup lives at the app root: it must not outlive this timeline (room switch, chat closed)…
    onDestroy(hideUnreadConversations);

    let unreadElsewhereStore = $derived(
        createUnreadElsewhereStore(gameScene.proximityChatRoomManager.roomsStore, room),
    );
    // …nor the count it was opened from.
    $effect(() => {
        if ($unreadElsewhereStore === 0) {
            untrack(hideUnreadConversations);
        }
    });
    let roomSidePanelToggleIsOpen = $derived($roomSidePanelStore.isOpen ?? false);
    let roomName = $derived(room?.name);
    let roomTypeStore = $derived(room.type);
    let avatarColorStore = $derived(room.avatarFallbackColor);
    let typingMembers = $derived(room.typingMembers);
    let timelineItems = $derived(room.timelineItems);
    let initializationState = $derived(room.initializationState);
    // threads exist only on ChatRoom, not when this timeline shows a thread (ThreadPanel).
    let threadsStore = $derived(isChatRoom(room) ? room.threads : undefined);
    let threadSummariesStore = $derived(threadsStore ?? emptyThreadSummaries);
    let unreadThreadCount = $derived($threadSummariesStore.filter((thread) => thread.hasUnreadMessages).length);
    let proximitySidePanelRoom = $derived(hasProximityChatSidePanel(room) ? room : undefined);
    let unreadQuestionCountStore = $derived(proximitySidePanelRoom?.unreadQuestionCount ?? emptyUnreadQuestionCount);
    let unreadSidePanelCount = $derived(unreadThreadCount + $unreadQuestionCountStore);
    /** Side panel sections promoted to text buttons when the header is wide enough. */
    let headerSections = $derived<{ section: RoomSidePanelSection; label: string }[]>(
        proximitySidePanelRoom
            ? [
                  { section: "participants", label: $LL.chat.roomPanel.sections.participants() },
                  { section: "polls", label: $LL.chat.roomPanel.sections.polls() },
                  { section: "questions", label: $LL.chat.question.title() },
              ]
            : [
                  { section: "participants", label: $LL.chat.roomPanel.sections.participants() },
                  { section: "threads", label: $LL.chat.roomPanel.sections.threads() },
                  { section: "polls", label: $LL.chat.roomPanel.sections.polls() },
              ],
    );
    let showBackButton = $derived(
        shouldShowBackToRoomList(roomListVisible, room.conversationKind === "thread", backAction !== undefined),
    );
    let shouldReserveHeaderEndSpace = $derived(
        shouldReserveFloatingCloseButtonSpace(
            $hideActionBarStoreBecauseOfChatBar,
            showRoomSidePanelToggle,
            roomSidePanelToggleIsOpen,
        ),
    );
    $effect(() => {
        if (initialMessagesLoaded && $roomTimelineFocusStore) {
            focusTimelineEvent($roomTimelineFocusStore).catch((error) => console.error(error));
        }
    });

    /** Rows of the last render, read only to reuse them in the next one: deliberately not $state. */
    let previousRenderItems: readonly RoomTimelineRenderItem[] = [];

    let renderItems = $derived.by(() => {
        const out = buildRenderItems($timelineItems ?? []);
        previousRenderItems = reuseUnchangedRenderItems(out, previousRenderItems);
        return previousRenderItems;
    });

    const MAX_INITIAL_FILL_ROUNDS = 5;
    /**
     * Extra pages fetched on open to reach the read marker. Bounded because each one is a sequential
     * round trip: past it the room opens at the bottom, as before.
     */
    const MAX_READ_MARKER_ROUNDS = 3;

    // Snapshot on open: setTimelineAsRead() moves the marker to the end as soon as the room is ready,
    // and the line must stay where the user stopped reading for as long as the room stays open.
    const readMarker = untrack(() => room.getReadMarker?.());
    let firstUnreadKey = $derived(readMarker ? findFirstUnreadKey(renderItems, readMarker, myChatID) : undefined);

    let windowSize = $state(TIMELINE_WINDOW_INITIAL_SIZE);
    let previousWindowTotal = 0;
    let previousWindowFirstKey: string | undefined;
    let windowedSlice = $derived(computeTimelineWindow(renderItems, windowSize, firstUnreadKey));
    let visibleRenderItems = $derived(windowedSlice.items);
    let hasHiddenOlderWindow = $derived(windowedSlice.startIndex > 0);

    $effect.pre(() => {
        const nextLength = renderItems.length;
        const nextFirstKey = renderItems[0]?.key;
        const adjusted = adjustWindowSizeOnItemsChange({
            currentWindowSize: untrack(() => windowSize),
            previousLength: previousWindowTotal,
            nextLength,
            previousFirstKey: previousWindowFirstKey,
            nextFirstKey,
            autoScroll: untrack(() => autoScroll),
        });
        previousWindowTotal = nextLength;
        previousWindowFirstKey = nextFirstKey;
        if (adjusted !== untrack(() => windowSize)) {
            windowSize = adjusted;
        }
    });

    onMount(() => {
        // Catches every height change: async markdown, lazy-loaded highlight.js, images, edits.
        // Runs after layout and before paint, so repositioning here is invisible.
        contentResizeObserver = new ResizeObserver(() => {
            if (!initialMessagesLoaded) return;
            if (scrollAnchor !== undefined) {
                restoreScrollAnchor();
                return;
            }
            if (autoScroll) scrollToMessageListBottom();
        });
        syncContentResizeObservations();

        initMessages()
            .catch((error) => console.error(error))
            .finally(() => focusPendingTimelineRequestOrScrollToBottom().catch((error) => console.error(error)))
            .finally(() => {
                positionedOnOpen = true;
            });

        return () => contentResizeObserver?.disconnect();
    });

    /**
     * Observes each <li>, not the <ul>: the list is capped by `max-h-full`, so its own box never
     * grows with the content and a ResizeObserver on it would never fire. Items are observed once
     * each — the initial callback on a newly observed item is what repositions after a prepend.
     */
    function syncContentResizeObservations() {
        if (!contentResizeObserver || !messageListRef) return;
        // The list's own box too: when something above the input opens (applications, attachments),
        // the list shrinks without any message changing, and a pinned list must stay pinned.
        if (!observedItems.has(messageListRef)) {
            observedItems.add(messageListRef);
            contentResizeObserver.observe(messageListRef);
        }
        for (const item of messageListRef.querySelectorAll<HTMLLIElement>("li[data-event-id]")) {
            if (observedItems.has(item)) continue;
            observedItems.add(item);
            contentResizeObserver.observe(item);
        }
    }

    onDestroy(() => {
        clearTimeout(scrollTimer);
        clearTimeout(programmaticScrollSettleTimer);
        clearTimeout(anchorIdleReleaseTimer);
        clearTimeout(anchorHardReleaseTimer);
    });

    /** Fills the viewport on open, one page at a time. Rounds are inherently sequential. */
    async function fillViewport(remainingRounds: number) {
        await room.loadMorePreviousMessages();
        // isViewportNotFilled() reads the DOM: without this it measures the pre-insert list.
        await tick();

        if (remainingRounds > 1 && get(room.hasPreviousMessage) && isViewportNotFilled()) {
            await fillViewport(remainingRounds - 1);
        }
    }

    async function loadUntilReadMarker(remainingRounds: number) {
        if (!readMarker || remainingRounds === 0 || !get(room.hasPreviousMessage)) return;
        if (isReadMarkerLoaded(renderItems, readMarker)) return;
        await room.loadMorePreviousMessages();
        await tick();
        await loadUntilReadMarker(remainingRounds - 1);
    }

    async function initMessages() {
        if (!messageListRef) return;
        initialMessagesLoaded = false;
        historyLoadFailed = false;
        olderLoadFailed = false;

        try {
            await room.ensureTimelineInitialized();
            if (get(room.isEncrypted) && get((await getMatrixSecurity()).isEncryptionRequiredAndNotSet)) {
                return;
            }

            await fillViewport(MAX_INITIAL_FILL_ROUNDS);
            await loadUntilReadMarker(MAX_READ_MARKER_ROUNDS);
        } catch (error) {
            console.error(`Failed to load messages: ${error}`);
            // A failed initialization has its own error state; this one covers the pages fetched after it.
            const initialized = get(room.initializationState) === "ready";
            historyLoadFailed = initialized;
            olderLoadFailed = initialized && get(room.timelineItems).length > 0;
        } finally {
            // Must be set even on failure, otherwise the $roomTimelineFocusStore effect stays frozen.
            initialMessagesLoaded = true;
        }
    }

    // Reruns the whole open: initMessages() retries the initialization too, then fetches the first pages.
    function retryLoading() {
        positionedOnOpen = false;
        initMessages()
            .catch((error) => console.error(error))
            .finally(() => focusPendingTimelineRequestOrScrollToBottom().catch((error) => console.error(error)))
            .finally(() => {
                positionedOnOpen = true;
            });
    }

    function hasPendingTimelineFocusRequest(
        request: RoomTimelineFocusRequest | undefined,
    ): request is RoomTimelineFocusRequest {
        return request !== undefined && request.roomId === room.id && request.sequence > lastTimelineFocusSequence;
    }

    async function focusPendingTimelineRequestOrScrollToBottom() {
        const pendingFocusRequest = get(roomTimelineFocusStore);

        // A message that cannot be found leaves the list where it was: the open places it as without the request.
        if (hasPendingTimelineFocusRequest(pendingFocusRequest) && (await focusTimelineEvent(pendingFocusRequest))) {
            return;
        }

        if (scrollToFirstUnread()) return;

        // Instant: a smooth scroll from top to bottom on a fresh room looks wrong, and it opens a
        // ~300ms window where handleScroll's debounce can paginate from scrollTop = 0.
        scrollToMessageListBottom("auto");
    }

    /** Opens on the "New messages" line when the unread messages do not fit on one screen. */
    function scrollToFirstUnread(): boolean {
        const divider = messageListRef?.querySelector<HTMLElement>("[data-testid='unreadMessagesDivider']");
        if (!messageListRef || !divider) return false;
        const dividerTop =
            divider.getBoundingClientRect().top - messageListRef.getBoundingClientRect().top + messageListRef.scrollTop;
        if (messageListRef.scrollHeight - dividerTop <= messageListRef.clientHeight) return false;

        // Explicit un-pin, as in focusTimelineEvent: the resize observer must not drag us to the bottom.
        autoScroll = false;
        releaseScrollAnchor();
        beginProgrammaticScroll("resync");
        messageListRef.scrollTop = dividerTop - UNREAD_DIVIDER_TOP_MARGIN_PX;
        return true;
    }

    // The read receipt clears the unread count and the "new messages" line: send one for what is on screen.
    // Only at the bottom of a visible list: on opening, on a new message there, and on getting back to the
    // bottom or to a hidden tab after new messages or while the room counts unread ones it shows no row for
    // (a thread reply). Not while the user reads history: the jump button counts those as new.
    let pageVisible = $state(document.visibilityState === "visible");
    let lastRenderedKey = $derived(renderItems[renderItems.length - 1]?.key);
    /** Deliberately not $state: only the receipt effect reads and writes it. */
    let lastMarkedKey: string | undefined;

    let readReceipts = $derived(room.readReceipts);
    let roomType = $derived(room.type);
    // In a group, the readers' faces go under my last message only; the others keep their tick.
    let lastOwnMessageId = $derived.by(() => {
        for (let i = renderItems.length - 1; i >= 0; i--) {
            const item = renderItems[i];
            if (item.kind === "item" && item.timelineItem.kind === "message" && item.timelineItem.message.isMyMessage) {
                return item.timelineItem.message.id;
            }
        }
        return undefined;
    });
    // The room's unread state is read, not tracked: this receipt does not clear a thread's count on the server,
    // whose next sync reports it again, so reacting to it would send a receipt per sync.
    $effect(() => {
        if (
            $initializationState === "ready" &&
            pageVisible &&
            positionedOnOpen &&
            autoScroll &&
            lastRenderedKey !== undefined &&
            (lastRenderedKey !== lastMarkedKey || untrack(() => get(room.hasUnreadMessages)))
        ) {
            lastMarkedKey = lastRenderedKey;
            untrack(() => room.setTimelineAsRead());
        }
    });

    $effect(() => {
        const items = renderItems;
        const lastKey = items[items.length - 1]?.key;

        // Newly rendered messages must be observed before they finish resizing.
        syncContentResizeObservations();

        if (!initialMessagesLoaded) {
            // Seed the baseline; onMount owns the initial scroll (bottom, or a pending focus request).
            lastSeenLastItemKey = lastKey;
            return;
        }

        // False by construction during back-pagination: prepending does not change the last item.
        const previousLastKey = lastSeenLastItemKey;
        const isNewLastItem = lastKey !== undefined && lastKey !== previousLastKey;
        lastSeenLastItemKey = lastKey;

        if (isNewLastItem) {
            untrack(() => {
                if (!autoScroll) newMessagesCount += countIncomingMessagesAfter(items, previousLastKey, myChatID);
            });
        }

        const lastItem = items[items.length - 1];
        const lastMessage =
            lastItem?.kind === "item" && lastItem.timelineItem.kind === "message"
                ? lastItem.timelineItem.message
                : undefined;

        const incomingSenderName = lastMessage?.sender?.username;
        // The count is 0 when the timeline was rebuilt: an old message must not be read as a new one.
        if (
            isNewLastItem &&
            lastKey !== undefined &&
            incomingSenderName &&
            lastMessage?.sender?.chatId !== myChatID &&
            countIncomingMessagesAfter(items, previousLastKey, myChatID) > 0
        ) {
            untrack(() => {
                incomingMessageAnnouncement = {
                    key: lastKey,
                    text: $LL.notification.message({ name: incomingSenderName }),
                };
            });
        }

        if (isNewLastItem && lastMessage?.sender?.chatId === myChatID) {
            // I just sent this: jump to it even if I was reading history.
            scrollToMessageListBottom();
            return;
        }
        // Older messages were prepended: hold position, never fall through to a bottom scroll.
        if (scrollAnchor !== undefined) {
            restoreScrollAnchor();
            return;
        }
        // untrack: scrollToMessageListBottom writes autoScroll, reading it reactively would re-enter.
        if (isNewLastItem && untrack(() => autoScroll)) {
            scrollToMessageListBottom();
        }
    });

    $effect(() => {
        if (autoScroll) newMessagesCount = 0;
    });

    function isAtBottom(): boolean {
        if (!messageListRef) return true;
        const distanceToBottom = messageListRef.scrollHeight - messageListRef.scrollTop - messageListRef.clientHeight;
        return distanceToBottom <= AUTO_SCROLL_THRESHOLD_PX;
    }

    /**
     * Programmatic scrolls emit `scroll` events just like user ones. Without this guard they would
     * clobber `autoScroll` mid-animation and trigger spurious backward pagination.
     */
    function beginProgrammaticScroll(kind: ProgrammaticScrollKind) {
        programmaticScrollKind = kind;
        armProgrammaticScrollSettle();
    }

    function armProgrammaticScrollSettle() {
        clearTimeout(programmaticScrollSettleTimer);
        programmaticScrollSettleTimer = setTimeout(() => {
            const kind = programmaticScrollKind;
            programmaticScrollKind = undefined;
            // "pin-bottom" deliberately does not resync: a smooth scroll freezes its target at call
            // time, so async markdown growing the list makes it land on the old bottom. Resyncing
            // would then read "not at bottom" and kill every later pin.
            if (kind === "resync") {
                autoScroll = isAtBottom();
            }
        }, PROGRAMMATIC_SCROLL_SETTLE_MS);
    }

    /** An explicit user gesture always wins over an in-flight programmatic animation. */
    function cancelProgrammaticScroll() {
        if (programmaticScrollKind === undefined) return;
        clearTimeout(programmaticScrollSettleTimer);
        programmaticScrollKind = undefined;
        autoScroll = isAtBottom();
    }

    function captureScrollAnchor() {
        if (!messageListRef) return;
        const containerTop = messageListRef.getBoundingClientRect().top;
        // Only real messages: day separators and loader/empty-state <li>s have no stable id and can
        // be inserted or removed by the prepend itself.
        const items = messageListRef.querySelectorAll<HTMLLIElement>("li[data-event-id]");
        for (const item of items) {
            const rect = item.getBoundingClientRect();
            if (rect.bottom > containerTop) {
                scrollAnchor = { element: item, offset: rect.top - containerTop };
                return;
            }
        }
        scrollAnchor = undefined;
    }

    function restoreScrollAnchor() {
        const anchor = scrollAnchor;
        if (!messageListRef || !anchor) return;
        if (!anchor.element.isConnected || !messageListRef.contains(anchor.element)) {
            // Anchor was unmounted (redaction, timeline rebuild). Releasing is the only safe move:
            // any fallback would be a guess, and a wrong guess is exactly the jump we are fixing.
            releaseScrollAnchor();
            return;
        }
        const containerTop = messageListRef.getBoundingClientRect().top;
        const delta = anchor.element.getBoundingClientRect().top - containerTop - anchor.offset;
        // Sub-pixel deltas are noise; writing scrollTop would emit a pointless scroll event.
        if (Math.abs(delta) < 1) return;
        beginProgrammaticScroll("resync");
        messageListRef.scrollTop += delta;
        armAnchorIdleRelease();
    }

    function releaseScrollAnchor() {
        scrollAnchor = undefined;
        clearTimeout(anchorIdleReleaseTimer);
        clearTimeout(anchorHardReleaseTimer);
    }

    function armAnchorIdleRelease() {
        clearTimeout(anchorIdleReleaseTimer);
        anchorIdleReleaseTimer = setTimeout(releaseScrollAnchor, ANCHOR_IDLE_RELEASE_MS);
    }

    function armAnchorHardRelease() {
        clearTimeout(anchorHardReleaseTimer);
        anchorHardReleaseTimer = setTimeout(releaseScrollAnchor, ANCHOR_MAX_HOLD_MS);
    }

    function scrollToMessageListBottom(behavior: ScrollBehavior = isReducedMotion() ? "auto" : "smooth") {
        if (messageListRef == undefined) return;
        releaseScrollAnchor();
        autoScroll = true;
        windowSize = TIMELINE_WINDOW_INITIAL_SIZE;
        beginProgrammaticScroll("pin-bottom");
        messageListRef.scroll({ top: messageListRef.scrollHeight, behavior });
    }

    function goBackAndClearSelectedChatMessage() {
        selectedChatMessageToReply.set(null);
        if (backAction) {
            backAction();
            if (!compact) shouldRestoreChatStateStore.set(false);
            return;
        }
        if (room.conversationKind === "thread" && room.parentRoom) {
            selectedRoomStore.set(room.parentRoom);
        } else {
            selectedRoomStore.set(undefined);
        }
        shouldRestoreChatStateStore.set(false);

        if (room instanceof ProximityChatRoom) {
            room.intentionallyClosed.set(true);
        }
    }

    function handleScroll() {
        if (messageListRef) {
            const { scrollHeight, scrollTop, clientHeight } = messageListRef;
            farFromBottom = scrollHeight - scrollTop - clientHeight > clientHeight;
        }
        if (programmaticScrollKind !== undefined) {
            // Keep extending the settle window while our own animation is still emitting events.
            armProgrammaticScrollSettle();
            return;
        }
        autoScroll = isAtBottom();
        // The user is driving: keep the anchor on where they are now, not where they were.
        if (scrollAnchor !== undefined) captureScrollAnchor();

        clearTimeout(scrollTimer);
        scrollTimer = setTimeout(loadMorePreviousMessages, 100);
    }

    function retryOlderMessages() {
        olderLoadFailed = false;
        loadMorePreviousMessages();
    }

    function revealOlderWindow(): boolean {
        if (!hasHiddenOlderWindow || !messageListRef) return false;
        const containerTop = messageListRef.getBoundingClientRect().top;
        const items = Array.from(messageListRef.querySelectorAll<HTMLLIElement>("li[data-event-id]"));
        const firstVisibleIndex = items.findIndex((item) => item.getBoundingClientRect().top >= containerTop);
        if (firstVisibleIndex === -1 || firstVisibleIndex >= PAGINATION_TRIGGER_ITEM_INDEX) {
            return false;
        }
        captureScrollAnchor();
        armAnchorHardRelease();
        windowSize = Math.min(renderItems.length, windowSize + TIMELINE_WINDOW_STEP);
        tick()
            .then(() => {
                restoreScrollAnchor();
                armAnchorIdleRelease();
            })
            .catch((error) => console.error(error));
        return true;
    }

    function loadMorePreviousMessages() {
        if (revealOlderWindow()) return;
        if (loadingMessagePromise || olderLoadFailed || !shouldLoadMoreMessages()) return;

        // Synchronous, before any await: the DOM here is exactly what the user is looking at.
        captureScrollAnchor();
        armAnchorHardRelease();

        if (messageListRef?.scrollTop === 0) {
            shouldDisplayLoader = true;
        }

        const pending = room
            .loadMorePreviousMessages()
            .then(() => tick())
            .then(() => restoreScrollAnchor());

        loadingMessagePromise = pending;
        pending
            .catch((error) => {
                console.error(`Failed to load messages: ${error}`);
                olderLoadFailed = true;
            })
            .finally(() => {
                // The identity check keeps a stale round from clearing a newer one.
                if (loadingMessagePromise === pending) loadingMessagePromise = undefined;
                shouldDisplayLoader = false;
                armAnchorIdleRelease();
            });
    }

    function shouldLoadMoreMessages(): boolean {
        if (!messageListRef || !get(room.hasPreviousMessage)) return false;
        // Compare against the container, not the viewport: the chat header pushes messageListRef
        // below y=0, so `top >= 0` matches items already scrolled out the top.
        const containerTop = messageListRef.getBoundingClientRect().top;
        const items = Array.from(messageListRef.querySelectorAll<HTMLLIElement>("li[data-event-id]"));
        const firstVisibleIndex = items.findIndex((item) => item.getBoundingClientRect().top >= containerTop);

        return firstVisibleIndex !== -1 && firstVisibleIndex < PAGINATION_TRIGGER_ITEM_INDEX;
    }

    function isViewportNotFilled() {
        return messageListRef ? messageListRef.scrollHeight <= messageListRef.clientHeight : false;
    }

    function onDropFiles(event: DragEvent) {
        if (event.dataTransfer?.files && event.dataTransfer.files.length > 0) {
            messageInputBarRef?.handleFiles(event.dataTransfer.files);
        }
    }

    // A request pending at open is asked for twice, by the open and by the $roomTimelineFocusStore effect.
    // The second ask waits for the first: the open has not placed the list until the focus has.
    function focusTimelineEvent(request: RoomTimelineFocusRequest): Promise<boolean> {
        if (focusing && focusing.sequence === request.sequence) return focusing.done;
        const done = scrollToTimelineEvent(request).finally(() => {
            focusing = undefined;
        });
        focusing = { sequence: request.sequence, done };
        return done;
    }

    /** True when the list now shows the requested message. */
    async function scrollToTimelineEvent(request: RoomTimelineFocusRequest): Promise<boolean> {
        if (!hasPendingTimelineFocusRequest(request)) {
            return false;
        }

        await tick();

        let target = Array.from(messageListRef?.querySelectorAll<HTMLLIElement>("li[data-event-id]") ?? []).find(
            (element) => element.dataset.eventId === request.eventId,
        );

        if (!target) {
            const loadedIndex = renderItems.findIndex(
                (item) => item.kind === "item" && item.timelineItem.id === request.eventId,
            );
            if (loadedIndex !== -1) {
                windowSize = windowSizeForTargetIndex(renderItems.length, windowSize, loadedIndex);
                await tick();
                target = Array.from(messageListRef?.querySelectorAll<HTMLLIElement>("li[data-event-id]") ?? []).find(
                    (element) => element.dataset.eventId === request.eventId,
                );
            }
        }

        if (!target) {
            const wasMadeVisible = (await room.ensureTimelineEventVisible?.(request.eventId)) ?? false;
            if (wasMadeVisible) {
                await tick();
                const loadedIndex = renderItems.findIndex(
                    (item) => item.kind === "item" && item.timelineItem.id === request.eventId,
                );
                if (loadedIndex !== -1) {
                    windowSize = windowSizeForTargetIndex(renderItems.length, windowSize, loadedIndex);
                    await tick();
                }
                target = Array.from(messageListRef?.querySelectorAll<HTMLLIElement>("li[data-event-id]") ?? []).find(
                    (element) => element.dataset.eventId === request.eventId,
                );
            }
        }

        if (!target) {
            return false;
        }

        lastTimelineFocusSequence = request.sequence;
        // Focusing an arbitrary event is an explicit un-pin: otherwise a ResizeObserver firing while
        // autoScroll is still true would drag us back to the bottom.
        autoScroll = false;
        releaseScrollAnchor();
        beginProgrammaticScroll("resync");
        target.scrollIntoView({ block: "center", behavior: isReducedMotion() ? "auto" : "smooth" });
        target.classList.add("highlight-message", "highlight-message-pulse");
        return true;
    }

    /** The pulse plays when its class is added: it goes when it ends, so the next focus plays it again. */
    function endHighlightPulse(event: AnimationEvent) {
        // Only the row carries the class: an animation ending inside a message leaves the pulse alone.
        if (event.target instanceof Element) event.target.classList.remove("highlight-message-pulse");
    }
</script>

<svelte:document onvisibilitychange={() => (pageVisible = document.visibilityState === "visible")} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
    class="flex flex-col flex-auto min-h-0 h-full w-full max-w-full"
    data-testid={timelineTestId}
    ondragover={(event) => event.preventDefault()}
    ondrop={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onDropFiles(event);
    }}
>
    {#if room !== undefined}
        {#if !compactHeader}
            <!-- A container, so the header can show more once the conversation itself is wide enough. -->
            <div class="@container flex flex-col gap-2">
                <div class="conversation-header p-2 flex items-center {shouldReserveHeaderEndSpace ? 'pe-14' : ''}">
                    <!-- No arrow while the room list is beside the timeline: the title then sits on the left, by its avatar. -->
                    {#if (chatRoomsEnableInAdmin || (compact && backAction)) && showBackButton}
                        <!-- Lit up while other conversations have unread messages, so they are not missed from here. -->
                        <div class="relative shrink-0">
                            <button
                                class="back-roomlist k-focus-ring k-press p-3 hover:bg-(--k-hover) rounded-(--k-radius-inner) aspect-square w-12 h-12 !text-(--k-fg) transition-colors {$unreadElsewhereStore >
                                0
                                    ? 'bg-(--k-elevated)'
                                    : ''}"
                                data-testid={backButtonTestId}
                                aria-label={$unreadElsewhereStore > 0
                                    ? $hasPendingMentionElsewhere
                                        ? $LL.chat.a11y.backWithMentionElsewhere()
                                        : $LL.chat.a11y.backWithUnreadElsewhere({ count: $unreadElsewhereStore })
                                    : $LL.chat.roomPanel.back()}
                                onclick={goBackAndClearSelectedChatMessage}
                            >
                                {#if direction === "rtl"}
                                    <IconChevronRight aria-hidden="true" font-size="20" />
                                {:else}
                                    <IconChevronLeft aria-hidden="true" font-size="20" />
                                {/if}
                            </button>
                            {#if $unreadElsewhereStore > 0}
                                <!-- A target of its own: the arrow always goes back to the list, the count jumps to a conversation. -->
                                <button
                                    type="button"
                                    class="hit-area-lg k-focus-ring absolute top-0 end-0 rounded-full p-0.5"
                                    data-testid="unreadElsewhereButton"
                                    aria-label={$LL.chat.a11y.showUnreadConversations()}
                                    aria-haspopup="true"
                                    aria-expanded={closeUnreadConversations !== undefined}
                                    bind:this={unreadElsewhereButton}
                                    onclick={toggleUnreadConversations}
                                >
                                    <!-- "@" until the conversation that mentioned the user is opened. -->
                                    <UnreadCount
                                        count={$unreadElsewhereStore}
                                        size="sm"
                                        ariaLabel=""
                                        variant={$hasPendingMentionElsewhere ? "mention" : "default"}
                                        text={$hasPendingMentionElsewhere ? "@" : undefined}
                                    />
                                </button>
                            {/if}
                        </div>
                    {:else if !roomListVisible}
                        <div class="p-3 rounded aspect-square w-12 h-12 shrink-0"></div>
                    {/if}
                    {#if roomListVisible}
                        <span class="shrink-0 ps-2">
                            <Avatar
                                compact
                                pictureStore={room.pictureStore}
                                fallbackName={$roomName}
                                color={$roomTypeStore === "direct" ? ($avatarColorStore ?? defaultColor) : null}
                            />
                        </span>
                    {/if}
                    <div class="min-w-0 grow px-2 {roomListVisible ? 'text-start' : 'text-center'}">
                        <div
                            class="text-sm font-bold line-clamp-2 break-words"
                            title={$roomName}
                            data-testid="roomName"
                        >
                            {$roomName}
                        </div>
                        <ConversationSubtitle {room} centered={!roomListVisible} />
                    </div>

                    {#if roomListVisible && showRoomSidePanelToggle && !compact}
                        <div
                            class="hidden @min-[600px]:flex items-center gap-1 shrink-0"
                            data-testid="roomHeaderSections"
                        >
                            {#each headerSections as { section, label } (section)}
                                {@const isActive =
                                    roomSidePanelToggleIsOpen && $roomSidePanelStore.activeSection === section}
                                <button
                                    type="button"
                                    class="hit-area-lg k-focus-ring k-press px-3 h-9 rounded-(--k-radius-inner) text-sm font-bold whitespace-nowrap !text-(--k-fg) hover:bg-(--k-hover) transition-colors {isActive
                                        ? 'bg-(--k-elevated)'
                                        : ''}"
                                    aria-pressed={isActive}
                                    onclick={() => roomSidePanelStore.setActiveSection(section)}
                                >
                                    {label}
                                </button>
                            {/each}
                        </div>
                    {/if}

                    {#if showRoomSidePanelToggle && !compact}
                        <button
                            type="button"
                            class="k-focus-ring k-press relative p-3 rounded-(--k-radius-inner) aspect-square w-12 h-12 shrink-0 !text-(--k-fg) hover:bg-(--k-hover) transition-colors {roomSidePanelToggleIsOpen
                                ? 'bg-(--k-elevated)'
                                : ''}"
                            data-testid="toggleRoomSidePanelButton"
                            title={roomSidePanelToggleIsOpen
                                ? $LL.chat.roomPanel.toggleClose()
                                : $LL.chat.roomPanel.toggleOpen()}
                            aria-pressed={roomSidePanelToggleIsOpen}
                            onclick={() => roomSidePanelStore.toggle()}
                        >
                            <IconInfoCircle aria-hidden="true" font-size="20" />
                            <span class="sr-only">
                                {roomSidePanelToggleIsOpen
                                    ? $LL.chat.roomPanel.toggleClose()
                                    : $LL.chat.roomPanel.toggleOpen()}
                            </span>
                            {#if unreadSidePanelCount > 0}
                                <span
                                    class="absolute right-2 top-2 h-2.5 w-2.5 rounded-full border border-solid border-contrast bg-success"
                                    data-testid="toggleRoomSidePanelUnreadBadge"
                                >
                                    <span class="sr-only">
                                        {$LL.chat.a11y.unreadCount({ count: unreadSidePanelCount })}
                                    </span>
                                </span>
                            {/if}
                        </button>
                    {:else if !roomListVisible}
                        <div class="p-3 rounded aspect-square w-12 h-12 shrink-0" aria-hidden="true"></div>
                    {/if}
                </div>
                <EnteredZoneBanner {room} />
                <ChatMessageBanner />
                {#if shouldDisplayLoader}
                    <div
                        class="flex justify-center items-center w-full pb-1 bg-transparent"
                        role="status"
                        aria-label={$LL.chat.loader()}
                    >
                        <IconLoader
                            aria-hidden="true"
                            class="animate-[spin_2s_linear_infinite] motion-essential"
                            font-size={25}
                        />
                    </div>
                {/if}
            </div>
        {/if}
        <div class="sr-only" aria-live="polite" aria-atomic="true">
            {#if incomingMessageAnnouncement}
                {#key incomingMessageAnnouncement.key}
                    <span>{incomingMessageAnnouncement.text}</span>
                {/key}
            {/if}
        </div>
        <div
            bind:this={messageListRef}
            bind:clientHeight={messageListHeight}
            class="flex overflow-auto k-scroll-y overscroll-contain h-full justify-center items-end relative"
            onscroll={handleScroll}
            onwheel={cancelProgrammaticScroll}
            ontouchstart={cancelProgrammaticScroll}
            onanimationend={endHighlightPulse}
        >
            <ul
                class="list-none p-0 flex-1 min-w-0 flex flex-col max-h-full pt-10 gap-1 {$timelineItems.length === 0
                    ? 'max-w-full items-center justify-center pb-4'
                    : 'max-w-3xl'}"
            >
                {#if $initializationState === "loading" || $initializationState === "idle" || (!initialMessagesLoaded && $timelineItems.length === 0)}
                    <!-- Until the first pages are in, an empty list means "not loaded yet", never "no message". -->
                    <RoomTimelineLoading />
                {:else if $initializationState === "error" || (historyLoadFailed && $timelineItems.length === 0)}
                    <li class="w-full flex justify-center px-3">
                        <EmptyState
                            role="alert"
                            size="sm"
                            title={$initializationState === "error"
                                ? $LL.chat.connectionError()
                                : $LL.chat.timeLine.loadError()}
                            description={$initializationState === "error"
                                ? $LL.chat.connectionErrorImpact()
                                : undefined}
                        >
                            {#snippet action()}
                                <button
                                    type="button"
                                    class="k-focus-ring k-press min-h-11 px-4 py-2 rounded-(--k-radius-control) bg-(--k-elevated) hover:bg-(--k-hover) text-(--k-fg) text-sm font-semibold transition-colors"
                                    data-testid="retryLoadingMessagesButton"
                                    onclick={retryLoading}
                                >
                                    {$LL.chat.timeLine.retry()}
                                </button>
                            {/snippet}
                        </EmptyState>
                    </li>
                {:else if $timelineItems.length === 0}
                    {#if room instanceof ProximityChatRoom}
                        <li class="w-full flex justify-center px-3">
                            <EmptyState title={$LL.chat.getCloserTitle()} description={$LL.chat.getCloserDesc()}>
                                {#snippet icon()}
                                    <img class="mx-auto" draggable="false" src={getCloseImg} alt="" />
                                {/snippet}
                            </EmptyState>
                        </li>
                    {:else}
                        <li class="w-full flex justify-center px-3 relative">
                            <EmptyState title={$LL.chat.noMessage()} description={$LL.chat.beFirst()}>
                                {#snippet icon()}
                                    <IconMailBox aria-hidden="true" font-size="40" />
                                {/snippet}
                            </EmptyState>
                        </li>
                    {/if}
                {/if}
                {#if olderLoadFailed}
                    <!-- Above the first message, where the missing ones would be: this row exists in every layout. -->
                    <li
                        class="flex flex-wrap items-center justify-center gap-2 w-full px-3 pt-1 text-sm text-(--k-fg-2)"
                        role="alert"
                        data-testid="olderMessagesLoadError"
                    >
                        <span>{$LL.chat.olderMessagesLoadFailed()}</span>
                        <button
                            type="button"
                            class="k-focus-ring k-press min-h-11 m-0 px-3 py-2 rounded-(--k-radius-inner) bg-(--k-elevated) hover:bg-(--k-hover) text-(--k-fg) text-sm cursor-pointer transition-colors"
                            data-testid="retryLoadingOlderMessages"
                            onclick={retryOlderMessages}
                        >
                            {$LL.chat.timeLine.retry()}
                        </button>
                    </li>
                {/if}
                {#each visibleRenderItems as item (item.key)}
                    <li class="last:pb-3" data-event-id={item.kind === "item" ? item.timelineItem.id : undefined}>
                        {#if item.key === firstUnreadKey}
                            <div
                                class="flex items-center gap-2 px-4 pt-2 pb-1 text-xs font-bold uppercase tracking-wider text-danger"
                                data-testid="unreadMessagesDivider"
                                data-options-obstacle
                            >
                                <span class="h-px flex-1 bg-danger/70"></span>
                                {$LL.chat.timeLine.unreadDivider()}
                                <span class="h-px flex-1 bg-danger/70"></span>
                            </div>
                        {/if}
                        {#if item.kind === "separator"}
                            <div class="flex justify-center items-center pt-3 pb-1 px-6">
                                <span
                                    class="text-xs font-condensed min-w-32 text-center block text-(--k-fg-muted) py-1.5 px-3"
                                    data-options-obstacle
                                >
                                    {item.label}
                                </span>
                            </div>
                        {:else if item.timelineItem.kind === "system"}
                            <MessageSystem message={item.timelineItem.message} />
                        {:else if item.timelineItem.kind === "poll"}
                            <PollCard poll={item.timelineItem.poll} />
                        {:else if item.timelineItem.kind === "question"}
                            <QuestionCard question={item.timelineItem.question} />
                        {:else}
                            <!-- Only my messages show receipts: the others' rows must not update on every receipt. -->
                            <Message
                                message={item.timelineItem.message}
                                showHeader={item.showHeader}
                                membersForMessageAvatars={room.membersForMessageAvatars}
                                showThreadSummary={room.conversationKind === "room"}
                                readReceipts={item.timelineItem.message.isMyMessage ? $readReceipts : undefined}
                                showReaders={$roomType === "multiple" &&
                                    item.timelineItem.message.id === lastOwnMessageId}
                                isDirect={$roomType === "direct"}
                                showTime={item.showTime}
                            />
                        {/if}
                    </li>
                {/each}
            </ul>
        </div>

        <!-- Not over a list squeezed out of sight: the button would float over the applications panel. -->
        {#if !autoScroll && (newMessagesCount > 0 || farFromBottom) && messageListHeight > JUMP_BUTTON_MIN_LIST_HEIGHT_PX}
            <!-- Zero-height anchor: the button floats over the bottom of the list without being part of its scroll. -->
            <div class="relative h-0">
                {#snippet newMessagesLabel()}
                    {$LL.chat.timeLine.newMessages({ count: newMessagesCount })}
                {/snippet}
                <!-- Without a label, no empty label span: it would push the arrow off-center. -->
                <Button
                    variant="secondary"
                    size="sm"
                    square={newMessagesCount === 0}
                    children={newMessagesCount > 0 ? newMessagesLabel : undefined}
                    class="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full shadow-lg whitespace-nowrap"
                    dataTestId="jumpToLatestMessages"
                    title={$LL.chat.timeLine.jumpToLatest()}
                    aria-label={newMessagesCount > 0 ? undefined : $LL.chat.timeLine.jumpToLatest()}
                    onclick={() => scrollToMessageListBottom()}
                >
                    {#snippet icon()}
                        <IconArrowDown aria-hidden="true" font-size="16" />
                    {/snippet}
                </Button>
            </div>
        {/if}

        <!-- Full width and never squeezed: a long message list must not shrink the input -->
        <div class="w-full shrink-0">
            {#if $shouldRetrySendingEvents}
                <!-- The input is disabled until the unsent messages are retried: say so here, where the user is. -->
                <RefreshChat />
            {/if}
            <!-- A copy: the proximity room pushes into the same array, which a prop would not see change. -->
            <TypingUsers
                typingMembers={$initializationState === "ready" ? [...$typingMembers] : []}
                isDirect={$roomTypeStore === "direct"}
            />
            {#key room}
                <MessageInputBar
                    disabled={$shouldRetrySendingEvents || $initializationState !== "ready"}
                    {room}
                    bind:this={messageInputBarRef}
                />
            {/key}
        </div>
    {/if}
</div>

<style>
    .conversation-header {
        border: 0;
        border-bottom: 1px solid rgb(255 255 255 / 0.1);
    }

    :global(li.highlight-message) {
        background-color: rgba(255, 255, 255, 0.1);
        border-radius: 8px;
    }

    /* A class of its own, so the next focus can play it again: it ends on the tint, which stays. */
    :global(li.highlight-message-pulse) {
        animation: highlight-pulse 2s ease-out;
    }

    @keyframes highlight-pulse {
        0% {
            background-color: rgba(255, 255, 255, 0.3);
        }
        100% {
            background-color: rgba(255, 255, 255, 0.1);
        }
    }
</style>
