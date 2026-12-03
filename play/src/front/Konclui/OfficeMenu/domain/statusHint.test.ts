import { describe, expect, it } from "vitest";
import { statusHintOf } from "./statusHint";

describe("statusHintOf", () => {
    it("says nothing for a status that changes nothing but the dot", () => {
        expect(statusHintOf({ mediaOff: false, notificationsOff: false })).toBeUndefined();
    });

    it("names the camera and the microphone when they go off and notifications keep coming", () => {
        expect(statusHintOf({ mediaOff: true, notificationsOff: false })).toBe("mediaOff");
    });

    it("names both when the camera, the microphone and the notifications go off", () => {
        expect(statusHintOf({ mediaOff: true, notificationsOff: true })).toBe("mediaAndNotificationsOff");
    });

    it("names the notifications alone when only they go off", () => {
        expect(statusHintOf({ mediaOff: false, notificationsOff: true })).toBe("notificationsOff");
    });
});
