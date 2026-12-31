// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, tick, unmount } from "svelte";
import { readable, writable } from "svelte/store";
import type { ChatMessage, ChatTimelineItem } from "../../Connection/ChatConnection";
import { roomTimelineFocusStore } from "../../Stores/RoomSidePanelStore";
import { loadLocaleAsync } from "../../../../i18n/i18n-util.async";
import { setLocale } from "../../../../i18n/i18n-svelte";
import RoomTimeline from "./RoomTimeline.svelte";

vi.mock("../../../Phaser/Game/GameManager", async () => {
    const { readable: r } = await import("svelte/store");
    return {
        gameManager: {
            chatConnection: { shouldRetrySendingEvents: r(false), roomsStore: r([]) },
            chatConnectionStore: r(undefined),
            getCurrentGameScene: () => ({
                room: { isChatEnabled: true },
                proximityChatRoomManager: { roomsStore: r([]) },
                userProviderMerger: Promise.resolve({}),
            }),
        },
    };
});
vi.mock("../../Stores/UnreadMessagesCountStore", async () => {
    const { readable: r } = await import("svelte/store");
    return { createUnreadElsewhereStore: () => r(0) };
});
vi.mock("../../../Phaser/Game/UI/UIWebsiteManager", () => ({ uiWebsiteManager: {} }));
vi.mock("./MessageInputBar.svelte", () => ({ default: () => ({}) }));
vi.mock("./ChatMessageBanner.svelte", () => ({ default: () => ({}) }));
vi.mock("./TypingUsers.svelte", () => ({ default: () => ({}) }));
vi.mock("./EnteredZoneBanner.svelte", () => ({ default: () => ({}) }));
vi.mock("./Message.svelte", () => ({ default: () => ({}) }));

function message(id: string, date: Date): ChatMessage {
    return {
        id,
        sender: { chatId: "@alice:test", spaceUserId: "space-alice", username: "@alice:test" },
        date,
        type: "text",
        isMyMessage: false,
    } as unknown as ChatMessage;
}

describe("RoomTimeline highlight replay", () => {
    let target: HTMLDivElement;
    let mounted: Record<string, unknown> | undefined;

    beforeAll(async () => {
        await loadLocaleAsync("en-US");
        setLocale("en-US");
    });

    beforeEach(() => {
        roomTimelineFocusStore.set(undefined);
        target = document.createElement("div");
        document.body.appendChild(target);
        Element.prototype.scroll = vi.fn();
        Element.prototype.scrollIntoView = vi.fn();
        globalThis.ResizeObserver = class {
            observe() {}
            unobserve() {}
            disconnect() {}
        };
    });

    afterEach(async () => {
        roomTimelineFocusStore.set(undefined);
        const instance = mounted;
        mounted = undefined;
        if (instance) {
            await unmount(instance);
        }
        target.remove();
        vi.restoreAllMocks();
    });

    it("keeps a focused message tinted after its pulse, and plays the pulse again when focused again", async () => {
        const items: ChatTimelineItem[] = Array.from({ length: 4 }, (_, i) => {
            const msg = message(`m${i}`, new Date(2026, 0, 5, 8, i));
            return { kind: "message", id: msg.id, date: msg.date, message: msg };
        });

        const room = {
            id: "!room:test",
            name: readable("Room"),
            type: readable("multiple"),
            conversationKind: "room",
            parentRoom: undefined,
            avatarFallbackColor: readable("#3366cc"),
            typingMembers: readable([]),
            timelineItems: writable<readonly ChatTimelineItem[]>(items),
            initializationState: writable<"idle" | "loading" | "ready" | "error">("ready"),
            initializationError: readable(undefined),
            threads: undefined,
            hasPreviousMessage: writable(false),
            readMarker: writable(undefined),
            readReceipts: writable(undefined),
            membersForMessageAvatars: readable(new Map()),
            init: vi.fn().mockResolvedValue(undefined),
            ensureTimelineInitialized: vi.fn().mockResolvedValue(undefined),
            loadMorePreviousMessages: vi.fn().mockResolvedValue(undefined),
            fetchPreviousMessages: vi.fn().mockResolvedValue(false),
            setTimelineAsRead: vi.fn().mockResolvedValue(undefined),
            ensureTimelineEventVisible: vi.fn().mockResolvedValue(false),
        };

        mounted = mount(RoomTimeline, { target, props: { room: room as never } });
        flushSync();
        await tick();
        await new Promise<void>((resolve) => {
            setTimeout(resolve, 10);
        });

        roomTimelineFocusStore.set({ roomId: "!room:test", eventId: "m1", sequence: 1 });
        flushSync();
        await tick();
        await new Promise<void>((resolve) => {
            setTimeout(resolve, 10);
        });

        const row = target.querySelector("li[data-event-id='m1']");
        if (!row) throw new Error("no row m1");
        const highlight = () => ({
            tinted: row.classList.contains("highlight-message"),
            pulsing: row.classList.contains("highlight-message-pulse"),
        });
        expect(highlight()).toEqual({ tinted: true, pulsing: true });

        row.appendChild(document.createElement("span")).dispatchEvent(new Event("animationend", { bubbles: true }));
        expect(highlight()).toEqual({ tinted: true, pulsing: true });
        row.dispatchEvent(new Event("animationend", { bubbles: true }));
        expect(highlight()).toEqual({ tinted: true, pulsing: false });

        roomTimelineFocusStore.set({ roomId: "!room:test", eventId: "m1", sequence: 2 });
        flushSync();
        await tick();
        await new Promise<void>((resolve) => {
            setTimeout(resolve, 10);
        });
        expect(highlight()).toEqual({ tinted: true, pulsing: true });
    });
});
