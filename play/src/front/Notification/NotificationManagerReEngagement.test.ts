// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Writable } from "svelte/store";

vi.mock("../Components/ActionBar/AvailabilityStatus/statusChanger", () => ({
    statusChanger: { allowNotificationSound: () => true },
}));
vi.mock("../Connection/LocalUserStore", () => ({ localUserStore: { getNotification: () => true } }));
vi.mock("../Phaser/Game/GameManager", () => ({ gameManager: {} }));
vi.mock("../Chat/Stores/SelectRoomStore", async () => {
    const { writable } = await import("svelte/store");
    return { selectedRoomStore: writable(undefined) };
});
vi.mock("../Stores/MyMediaStore", async () => {
    const { writable } = await import("svelte/store");
    return { proximityMeetingStore: writable(false) };
});
vi.mock("../Stores/ChatStore", async () => {
    const { writable } = await import("svelte/store");
    return { chatVisibilityStore: writable(false) };
});
vi.mock("../Chat/Stores/ChatStore", () => ({ navChat: { switchToChat: () => {} } }));
vi.mock("../Stores/DesktopStatusStore", async () => {
    const { writable } = await import("svelte/store");
    return { desktopAwayStore: writable(false) };
});
const { startRestoredStatusNotice } = vi.hoisted(() => ({ startRestoredStatusNotice: vi.fn() }));
vi.mock("../Rules/StatusRules/restoredStatusNotice", () => ({ startRestoredStatusNotice }));
// The count the chat shows: the manager loads it only when the tab first leaves the member's sight.
vi.mock("./chatUnreadCount", async () => {
    const { writable } = await import("svelte/store");
    return { chatUnreadCountStore: writable(0) };
});

class FakeBroadcastChannel {
    onmessage: unknown = null;
    close() {}
}

// What brings a member back to the tab, besides the system notifications, is started by the manager when it loads.
// The first import of the manager loads the whole status and chat graph, which takes seconds on a loaded machine.
describe("the manager starts what brings a member back to the tab", { timeout: 60_000 }, () => {
    const listeners: Array<[EventTarget, string, EventListenerOrEventListenerObject]> = [];
    let tabHasFocus = true;
    // A dynamic import takes a few ticks of the module loader to settle.
    const settle = () =>
        new Promise<void>((resolve) => {
            setTimeout(resolve, 100);
        });

    const trackListeners = (target: EventTarget) => {
        const add = target.addEventListener.bind(target);
        vi.spyOn(target, "addEventListener").mockImplementation((type, listener, options) => {
            if (listener) {
                listeners.push([target, type, listener]);
            }
            add(type, listener, options);
        });
    };
    const loadManager = async () => {
        vi.resetModules();
        const { notificationManager } = await import("./NotificationManager");
        const { chatUnreadCountStore } = await import("./chatUnreadCount");
        return { notificationManager, unread: chatUnreadCountStore as unknown as Writable<number> };
    };
    const loseTheFocus = () => {
        tabHasFocus = false;
        window.dispatchEvent(new Event("blur"));
    };

    beforeEach(() => {
        vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);
        document.title = "Koncluí";
        // jsdom never has the focus: say the tab is in the member's sight, as it is for a member who works in it.
        tabHasFocus = true;
        vi.spyOn(document, "hasFocus").mockImplementation(() => tabHasFocus);
        trackListeners(document);
        trackListeners(window);
        startRestoredStatusNotice.mockClear();
    });

    afterEach(() => {
        for (const [target, type, listener] of listeners.splice(0)) {
            target.removeEventListener(type, listener);
        }
        Reflect.deleteProperty(window, "WAD");
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it("shows the unread count in the tab title once the tab loses the focus", async () => {
        const { unread } = await loadManager();
        unread.set(3);

        expect(document.title).toBe("Koncluí");

        loseTheFocus();
        await settle();

        expect(document.title).toBe("(3) Koncluí");
        unread.set(0);
        expect(document.title).toBe("Koncluí");
    });

    it("does not touch the title of a tab the member never leaves", async () => {
        const { unread } = await loadManager();

        unread.set(5);
        await settle();

        expect(document.title).toBe("Koncluí");
    });

    it("leaves the title to the desktop app, which shows the count on its own badge", async () => {
        Object.defineProperty(window, "WAD", { value: { desktop: true }, configurable: true });
        const { unread } = await loadManager();
        unread.set(3);

        loseTheFocus();
        await settle();

        expect(document.title).toBe("Koncluí");
    });

    it("starts the notice of a restored status once", async () => {
        await loadManager();

        expect(startRestoredStatusNotice).toHaveBeenCalledOnce();
    });
});
