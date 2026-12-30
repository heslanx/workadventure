// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, tick, unmount } from "svelte";
import { readable, writable } from "svelte/store";
import RoomTimeline from "../../../../../src/front/Chat/Components/Room/RoomTimeline.svelte";
import { setLocale } from "../../../../../src/i18n/i18n-svelte";
import { loadLocaleAsync } from "../../../../../src/i18n/i18n-util.async";

vi.mock("../../../../../src/front/Chat/Connection/Proximity/ProximityChatRoom", () => ({
    ProximityChatRoom: class {},
}));

vi.mock("../../../../../src/front/Connection/LocalUserStore", () => ({
    localUserStore: new Proxy(
        {
            getChatSound: () => false,
            getVolumeProximityDiscussion: () => 1,
        },
        {
            get(target, prop) {
                if (prop in target) {
                    return target[prop as keyof typeof target];
                }
                return () => false;
            },
        },
    ),
}));

vi.mock("../../../../../src/front/Chat/Connection/Matrix/getMatrixSecurity", () => ({
    getMatrixSecurity: () => ({
        canSendMessage: () => true,
    }),
}));

vi.mock("../../../../../src/front/Chat/Stores/UnreadMessagesCountStore", () => ({
    createUnreadElsewhereStore: () => readable(0),
    getUnreadConversationsElsewhere: () => [],
}));

vi.mock("../../../../../src/front/Chat/Stores/ChatMessageBannerStore", () => ({
    hasPendingMentionElsewhere: readable(false),
}));

vi.mock("../../../../../src/front/Chat/Stores/ChatStore", () => ({
    selectedRoomStore: writable(undefined),
    chatVisibilityStore: writable(true),
    chatSearchBarVisibleStore: writable(false),
    chatSearchResultStore: writable(undefined),
    activeThreadStore: writable(undefined),
    selectedChatMessageToReply: writable(undefined),
    selectedChatMessageToEdit: writable(undefined),
    roomTimelineFocusStore: writable(undefined),
    initializeChatVisibilitySubscription: () => () => {},
}));

vi.mock("../../../../../src/front/Phaser/Game/GameManager", () => ({
    gameManager: {
        chatConnection: {
            getUser: () => undefined,
        },
        getCurrentGameScene: () => ({
            room: {
                isChatEnabled: true,
            },
            proximityChatRoomManager: {
                roomsStore: readable([]),
            },
        }),
    },
}));

vi.mock("../../../../../src/front/Chat/Stores/RoomSidePanelStore", () => ({
    roomSidePanelStore: readable({ isOpen: false }),
    roomTimelineFocusRequestStore: writable(undefined),
    roomTimelineFocusStore: writable(undefined),
}));

vi.mock("../../../../../src/front/Chat/Components/Room/Message.svelte", () => ({ default: () => {} }));
vi.mock("../../../../../src/front/Chat/Components/Room/MessageInputBar.svelte", () => ({ default: () => {} }));
vi.mock("../../../../../src/front/Chat/Components/Room/MessageSystem.svelte", () => ({ default: () => {} }));
vi.mock("../../../../../src/front/Chat/Components/Room/PollCard.svelte", () => ({ default: () => {} }));
vi.mock("../../../../../src/front/Chat/Components/Room/QuestionCard.svelte", () => ({ default: () => {} }));
vi.mock("../../../../../src/front/Chat/Components/Room/ChatMessageBanner.svelte", () => ({ default: () => {} }));
vi.mock("../../../../../src/front/Chat/Components/Room/ConversationSubtitle.svelte", () => ({ default: () => {} }));
vi.mock("../../../../../src/front/Chat/Components/Room/EnteredZoneBanner.svelte", () => ({ default: () => {} }));
vi.mock("../../../../../src/front/Chat/Components/RefreshChat.svelte", () => ({ default: () => {} }));
vi.mock("../../../../../src/front/Chat/Components/UnreadConversationsPopover.svelte", () => ({ default: () => {} }));
vi.mock("../../../../../src/front/Chat/Components/UnreadCount.svelte", () => ({ default: () => {} }));
vi.mock("../../../../../src/front/Chat/Components/Avatar.svelte", () => ({ default: () => {} }));
vi.mock("../../../../../src/front/Components/UI/Button.svelte", () => ({ default: () => {} }));

function at(day: number, hour: number, minute: number): Date {
    return new Date(2026, 0, day, hour, minute, 0, 0);
}

describe("RoomTimeline day separator locale", () => {
    let target: HTMLDivElement;
    let mounted: ReturnType<typeof mount> | undefined;

    beforeAll(async () => {
        if (typeof globalThis.ResizeObserver === "undefined") {
            globalThis.ResizeObserver = class {
                observe() {}
                unobserve() {}
                disconnect() {}
            };
        }
        if (typeof Element !== "undefined" && !Element.prototype.scroll) {
            Element.prototype.scroll = () => {};
        }
        await loadLocaleAsync("en-US");
        setLocale("en-US");
    });

    beforeEach(() => {
        vi.useFakeTimers();
        target = document.createElement("div");
        document.body.appendChild(target);
    });

    afterEach(async () => {
        const current = mounted;
        mounted = undefined;
        if (current) {
            await unmount(current);
        }
        target.remove();
        setLocale("en-US");
        vi.useRealTimers();
    });

    it("formats older day separators in the chat locale instead of runtime default", async () => {
        await loadLocaleAsync("fr-FR");
        setLocale("fr-FR");

        vi.setSystemTime(at(7, 12, 0));

        const timelineItems = writable([
            {
                id: "msg-older",
                type: "message",
                date: at(2, 9, 0),
                author: { name: "Alice", isMe: false },
                body: "Salut",
            },
            {
                id: "msg-yesterday",
                type: "message",
                date: at(6, 10, 0),
                author: { name: "Alice", isMe: false },
                body: "Hier",
            },
            {
                id: "msg-today",
                type: "message",
                date: at(7, 11, 0),
                author: { name: "Alice", isMe: false },
                body: "Aujourd'hui",
            },
        ]);

        const room = {
            id: "!room:example.org",
            name: readable("General"),
            timelineItems,
            hasPreviousMessage: readable(false),
            isLoadingPreviousMessage: readable(false),
            typingMembers: readable([]),
            members: readable([]),
            canLoadMore: () => false,
            ensureTimelineInitialized: async () => {},
            loadMore: async () => {},
            sendMessage: async () => {},
            markAsRead: async () => {},
        };

        mounted = mount(RoomTimeline, {
            target,
            props: {
                room: room as never,
            },
        });

        flushSync();
        await tick();

        const expectedOlder = new Intl.DateTimeFormat("fr-FR", {
            weekday: "short",
            day: "numeric",
            month: "short",
        }).format(at(2, 9, 0));

        const text = target.textContent ?? "";
        expect(text).toContain(expectedOlder);
        expect(text).toContain("Hier");
        expect(text).toContain("Aujourd'hui");

        setLocale("en-US");
        flushSync();
        await tick();

        const expectedOlderEn = new Intl.DateTimeFormat("en-US", {
            weekday: "short",
            day: "numeric",
            month: "short",
        }).format(at(2, 9, 0));
        expect(target.textContent ?? "").toContain(expectedOlderEn);
    });
});
