import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { get } from "svelte/store";
import { loadLocale } from "../../../../i18n/i18n-util.sync";
import { setLocale } from "../../../../i18n/i18n-svelte";
import { warningMessageStore } from "../../../Stores/ErrorStore";
import { toggleRoomMute } from "./toggleRoomMute";

beforeAll(() => {
    loadLocale("en-US");
    setLocale("en-US");
});

afterEach(() => {
    for (const warning of get(warningMessageStore)) {
        if (warning.id) warningMessageStore.removeWarningMessage(warning.id);
    }
    vi.restoreAllMocks();
});

const flush = () =>
    new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
    });

describe("toggleRoomMute", () => {
    it("mutes a room that is not muted, and says nothing when the server takes the rule", async () => {
        const muteNotification = vi.fn(() => Promise.resolve());
        const unmuteNotification = vi.fn(() => Promise.resolve());

        toggleRoomMute({ muteNotification, unmuteNotification }, false);
        await flush();

        expect(muteNotification).toHaveBeenCalledOnce();
        expect(unmuteNotification).not.toHaveBeenCalled();
        expect(get(warningMessageStore)).toHaveLength(0);
    });

    it("tells the member the room is still on when muting is refused", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        const muteNotification = vi.fn(() => Promise.reject(new Error("M_FORBIDDEN")));

        toggleRoomMute({ muteNotification, unmuteNotification: vi.fn(() => Promise.resolve()) }, false);
        await flush();

        expect(get(warningMessageStore).map((warning) => warning.message)).toEqual([
            "Could not mute this room. Notifications are still on. Try again.",
        ]);
    });

    it("tells the member the room is still muted when unmuting is refused", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        const unmuteNotification = vi.fn(() => Promise.reject(new Error("offline")));

        toggleRoomMute({ muteNotification: vi.fn(() => Promise.resolve()), unmuteNotification }, true);
        await flush();

        expect(unmuteNotification).toHaveBeenCalledOnce();
        expect(get(warningMessageStore).map((warning) => warning.message)).toEqual([
            "Could not unmute this room. It is still muted. Try again.",
        ]);
    });
});
