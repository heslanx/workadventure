import { AvailabilityStatus } from "@workadventure/messages";
import { describe, expect, it, vi } from "vitest";
import { StatusStrategyFactory } from "../../../Rules/StatusRules/StatusFactory/StatusStrategyFactory";
import { mediaHeldByStatus } from "../../../Stores/MediaHeldByStatus";
import { statusHintOf } from "../domain/statusHint";
import { STATUS_CHOICES } from "../domain/officeMenu";
import { statusEffectsOf } from "./statusEffects";
import { statusOfChoice } from "./menuStatus";

// The real strategies reach popups and MediaStore, whose module graph cycles back through MediaManager and dies on
// import (Rules/StatusRules/tests/status.test.ts stubs the same leaves). The rules under test are the real ones.
vi.mock("../../../Rules/StatusRules/statusChangerFunctions", () => ({
    askToChangeStatus: vi.fn(),
    askIfUserWantToJoinBubbleOf: vi.fn(),
    resetAllStatusStoreExcept: vi.fn(),
}));
vi.mock("../../../Stores/PopupStore", () => ({ popupStore: { addPopup: vi.fn(), removePopup: vi.fn() } }));
vi.mock("../../../Stores/MediaStore", async () => {
    const { writable } = await import("svelte/store");
    const { AvailabilityStatus } = await import("@workadventure/messages");
    return { availabilityStatusStore: writable(AvailabilityStatus.ONLINE) };
});
vi.mock("../../../Utils/AvailabilityStatus", () => ({ getColorHexOfStatus: () => "#000000" }));
vi.mock("../../../Connection/LocalUserStore", () => ({
    localUserStore: {
        getLastNotificationPermissionRequest: vi.fn(),
        setLastNotificationPermissionRequest: vi.fn(),
    },
}));
vi.mock("../../../Connection/Room", () => ({ Room: {} }));

// Every status upstream knows, by name: the enum also holds the reverse mapping of its numbers.
const ALL_STATUSES = Object.values(AvailabilityStatus).filter(
    (value): value is AvailabilityStatus => typeof value === "number",
);

describe("statusEffectsOf", () => {
    it("says Busy turns the camera and the microphone off and keeps the notifications", () => {
        expect(statusEffectsOf(AvailabilityStatus.BUSY)).toEqual({ mediaOff: true, notificationsOff: false });
    });

    it.each([AvailabilityStatus.BACK_IN_A_MOMENT, AvailabilityStatus.DO_NOT_DISTURB])(
        "says status %s turns the camera, the microphone and the notifications off",
        (status) => {
            expect(statusEffectsOf(status)).toEqual({ mediaOff: true, notificationsOff: true });
        },
    );

    it("says nothing is off while you are available", () => {
        expect(statusEffectsOf(AvailabilityStatus.ONLINE)).toEqual({ mediaOff: false, notificationsOff: false });
    });

    it.each(ALL_STATUSES)(
        "follows upstream's two rules for status %s, so a status added to either has its hint",
        (status) => {
            const held = mediaHeldByStatus(status, false, undefined);
            const silent = !StatusStrategyFactory.createStrategy(status).allowNotificationSound();

            const effects = statusEffectsOf(status);
            const hint = statusHintOf(effects);

            expect(effects.mediaOff).toBe(held.camera || held.microphone);
            expect(effects.notificationsOff).toBe(silent);
            // The line exists exactly for a status one of the rules acts on.
            expect(hint !== undefined).toBe(held.camera || held.microphone || silent);
        },
    );

    it("gives every status the menu offers that turns the camera or the microphone off a hint that says so", () => {
        const hinted = STATUS_CHOICES.filter((choice) => statusEffectsOf(statusOfChoice(choice)).mediaOff);

        expect(hinted).toEqual(["busy", "away", "doNotDisturb"]);
        for (const choice of hinted) {
            expect(["mediaOff", "mediaAndNotificationsOff"]).toContain(
                statusHintOf(statusEffectsOf(statusOfChoice(choice))),
            );
        }
    });
});
