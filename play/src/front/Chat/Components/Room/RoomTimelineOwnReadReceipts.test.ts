// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, tick, unmount } from "svelte";
import { readable, writable } from "svelte/store";
import type { ChatMessage, ChatTimelineItem } from "../../Connection/ChatConnection";
import { loadLocaleAsync } from "../../../../i18n/i18n-util.async";
import { setLocale } from "../../../../i18n/i18n-svelte";
import RoomTimeline from "./RoomTimeline.svelte";

const rows = vi.hoisted(() => ({
    reads: new Map<string, number>(),
    props: new Map<string, { readReceipts: unknown }>(),
    stops: [] as (() => void)[],
}));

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
vi.mock("../../../Phaser/Game/UI/UIWebsiteManager", () => ({ uiWebsiteManager: {} }));
vi.mock("./MessageInputBar.svelte", () => ({ default: () => ({}) }));
vi.mock("./ChatMessageBanner.svelte", () => ({ default: () => ({}) }));
vi.mock("./TypingUsers.svelte", () => ({ default: () => ({}) }));
vi.mock("./EnteredZoneBanner.svelte", () => ({ default: () => ({}) }));
vi.mock("../../Stores/UnreadMessagesCountStore", async () => {
    const { readable: r } = await import("svelte/store");
    return { createUnreadElsewhereStore: () => r(0) };
});
vi.mock("./Message.svelte", async () => {
    const { toStore } = await import("svelte/store");
    return {
        default: (_anchor: unknown, props: { message: ChatMessage } & Record<string, unknown>) => {
            const rowProps = toStore(() => {
                const id = props.message.id;
                rows.reads.set(id, (rows.reads.get(id) ?? 0) + 1);
                rows.props.set(id, { readReceipts: props.readReceipts });
                return Object.keys(props).map((name) => props[name]);
            });
            rows.stops.push(rowProps.subscribe(() => {}));
            return {};
        },
    };
});

type Sender = { chatId: string; spaceUserId: string };
const alice: Sender = { chatId: "@alice:test", spaceUserId: "space-alice" };
const bob: Sender = { chatId: "@bob:test", spaceUserId: "space-bob" };
const me: Sender = { chatId: "@me:test", spaceUserId: "space-me" };

function message(id: string, sender: Sender, date: Date): ChatMessage {
    return {
        id,
        sender: { ...sender, username: sender.chatId },
        date,
        type: "text",
        isMyMessage: sender === me,
    } as unknown as ChatMessage;
}

function item(chatMessage: ChatMessage): ChatTimelineItem {
    return { kind: "message", id: chatMessage.id, date: chatMessage.date, message: chatMessage };
}

function at(day: number, hours: number, minutes: number): Date {
    return new Date(2026, 0, day, hours, minutes);
}

describe("RoomTimeline own read receipts", () => {
    let target: HTMLDivElement;
    let mounted: Record<string, unknown> | undefined;

    beforeAll(async () => {
        await loadLocaleAsync("en-US");
        setLocale("en-US");
    });

    beforeEach(() => {
        rows.reads.clear();
        rows.props.clear();
        rows.stops.length = 0;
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
        for (const stop of rows.stops) stop();
        const instance = mounted;
        mounted = undefined;
        if (instance) {
            await unmount(instance);
        }
        target.remove();
        vi.restoreAllMocks();
    });

    it("passes readReceipts only to the user's own message rows", async () => {
        const readReceipts = writable<unknown>({ version: 1 });
        const items: ChatTimelineItem[] = Array.from({ length: 6 }, (_, i) =>
            item(message(`m${i}`, i % 2 === 0 ? alice : bob, at(5, 8, i))),
        );
        items.splice(2, 0, item(message("mine1", me, at(5, 9, 0))));
        items.splice(5, 0, item(message("mine2", me, at(5, 9, 1))));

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
            readReceipts,
            membersForMessageAvatars: readable(new Map()),
            init: vi.fn().mockResolvedValue(undefined),
            ensureTimelineInitialized: vi.fn().mockResolvedValue(undefined),
            fetchPreviousMessages: vi.fn().mockResolvedValue(false),
            setTimelineAsRead: vi.fn().mockResolvedValue(undefined),
            ensureTimelineEventVisible: vi.fn().mockResolvedValue(false),
        };

        mounted = mount(RoomTimeline, { target, props: { room: room as never } });
        flushSync();
        await tick();

        const before = new Map(rows.reads);
        readReceipts.set({ version: 2 });
        flushSync();
        await tick();

        const updated = [...rows.reads].filter(([id, reads]) => reads !== before.get(id)).map(([id]) => id);
        expect(updated).toEqual(["mine1", "mine2"]);
        expect(rows.props.get("mine1")?.readReceipts).toEqual({ version: 2 });
        expect(rows.props.get("m0")?.readReceipts).toBeUndefined();
    });
});
