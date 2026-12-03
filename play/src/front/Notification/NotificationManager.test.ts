// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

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
// The notice of a restored status reaches the status stores; the manager only starts it.
vi.mock("../Rules/StatusRules/restoredStatusNotice", () => ({ startRestoredStatusNotice: vi.fn() }));
vi.mock("../Stores/DesktopStatusStore", async () => {
    const { writable } = await import("svelte/store");
    return { desktopAwayStore: writable(false) };
});

class FakeBroadcastChannel {
    onmessage: unknown = null;
    close() {}
}

// Safari on an iPhone, outside an installed web app, has no `Notification` global at all.
// Each test loads the manager again with its whole status and chat graph, which takes seconds on a loaded machine.
describe("notifications in a browser without the Notification API", { timeout: 60_000 }, () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        vi.resetModules();
    });

    async function loadWithoutNotificationApi() {
        vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);
        vi.stubGlobal("Notification", undefined);
        // `typeof Notification` must be "undefined", as on the iPhone: an undefined global property is enough.
        Reflect.deleteProperty(globalThis, "Notification");
        const { notificationManager } = await import("./NotificationManager");
        const { BubbleNotification } = await import("./BubbleNotification");
        return { notificationManager, BubbleNotification };
    }

    it("answers that there is no system notification instead of throwing, and says why once", async () => {
        const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
        const { notificationManager } = await loadWithoutNotificationApi();

        expect(notificationManager.hasNotification()).toBe(false);
        expect(notificationManager.hasNotification()).toBe(false);

        expect(warn).toHaveBeenCalledTimes(1);
    });

    it("does not throw when a bubble notification is sent anyway", async () => {
        vi.spyOn(console, "warn").mockImplementation(() => {});
        const { BubbleNotification } = await loadWithoutNotificationApi();

        await expect(new BubbleNotification("Alice wants to talk").sendNotification()).resolves.toBeUndefined();
    });

    it("still relies on the permission where the API exists", async () => {
        vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);
        vi.stubGlobal("Notification", { permission: "granted" });
        const { notificationManager } = await import("./NotificationManager");

        expect(notificationManager.hasNotification()).toBe(true);
    });
});
