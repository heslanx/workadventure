// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import { AvailabilityStatus } from "@workadventure/messages";
import { loadLocale } from "../../../i18n/i18n-util.sync";
import { setLocale } from "../../../i18n/i18n-svelte";
import type { RequestedStatus } from "./statusRules";
import StatusReminderPopup from "./StatusReminderPopup.svelte";

const { resetAllStatusStoreExcept, closeChangeStatusConfirmationModal, applyTimedRules } = vi.hoisted(() => ({
    resetAllStatusStoreExcept: vi.fn(),
    closeChangeStatusConfirmationModal: vi.fn(),
    applyTimedRules: vi.fn(),
}));
// The functions reach MediaStore, whose module graph does not load in a unit test.
vi.mock("./statusChangerFunctions", () => ({ resetAllStatusStoreExcept, closeChangeStatusConfirmationModal }));
vi.mock("../../Components/ActionBar/AvailabilityStatus/statusChanger", () => ({ statusChanger: { applyTimedRules } }));

describe("StatusReminderPopup", () => {
    const target = document.createElement("div");
    let component: ReturnType<typeof mount> | undefined;

    const render = (status: RequestedStatus, reason: "stillThere" | "restored") => {
        component = mount(StatusReminderPopup, { target, props: { status, reason } });
        flushSync();
    };
    const text = () =>
        target.querySelector('[data-testid="status-reminder"]')?.textContent?.replace(/\s+/g, " ").trim();
    const buttonLabels = () =>
        Array.from(target.querySelectorAll("button")).map((button) => button.textContent?.trim());

    beforeEach(() => {
        loadLocale("en-US");
        setLocale("en-US");
        document.body.appendChild(target);
    });

    afterEach(async () => {
        const mounted = component;
        component = undefined;
        if (mounted) {
            await unmount(mounted);
        }
        target.remove();
        vi.clearAllMocks();
    });

    describe("after the wait of the status rule", () => {
        it("says which status it is about and for how long, so the member knows why it asks", () => {
            render(AvailabilityStatus.BUSY, "stillThere");

            expect(text()).toContain("Your status has been Busy for 1 h.");
            expect(text()).toContain("Do you want to go back online?");
            expect(text()).toContain("If you keep it, we ask again in 1 h.");
        });

        it("says 4 hours for Do not disturb and 1 hour for Back in a moment", async () => {
            render(AvailabilityStatus.DO_NOT_DISTURB, "stillThere");
            expect(text()).toContain("Your status has been Do not disturb for 4 h.");
            await unmount(component as ReturnType<typeof mount>);

            render(AvailabilityStatus.BACK_IN_A_MOMENT, "stillThere");
            expect(text()).toContain("Your status has been Back in a moment for 1 h.");
        });

        it("offers to go back online, or to stay", () => {
            render(AvailabilityStatus.BUSY, "stillThere");

            expect(buttonLabels()).toEqual(["Stay as I am", "Go back online"]);
        });

        it("goes back online with the button, and clears the saved status", () => {
            render(AvailabilityStatus.BUSY, "stillThere");

            target.querySelectorAll("button")[1]?.click();

            expect(resetAllStatusStoreExcept).toHaveBeenCalledOnce();
            expect(closeChangeStatusConfirmationModal).toHaveBeenCalledOnce();
        });

        it("is dismissed with Escape from anywhere, and keeping the status starts the same wait again", () => {
            render(AvailabilityStatus.BUSY, "stillThere");

            window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));

            expect(applyTimedRules).toHaveBeenCalledOnce();
            expect(closeChangeStatusConfirmationModal).toHaveBeenCalledOnce();
            expect(resetAllStatusStoreExcept).not.toHaveBeenCalled();
        });

        it("does not take the focus from what the member is typing", () => {
            const field = document.createElement("textarea");
            document.body.appendChild(field);
            field.focus();

            render(AvailabilityStatus.BUSY, "stillThere");

            expect(document.activeElement).toBe(field);
            field.remove();
        });
    });

    describe("at entry, for a status saved from a visit before", () => {
        it("says the status is still on and that the camera, the microphone, the notifications and the sounds are off", () => {
            render(AvailabilityStatus.DO_NOT_DISTURB, "restored");

            expect(text()).toContain("Your status is still Do not disturb, as you left it.");
            expect(text()).toContain("Your camera and microphone are off.");
            expect(text()).toContain("Notifications and sounds are paused.");
        });

        it("does not say the notifications are paused for Busy, which keeps them on", () => {
            render(AvailabilityStatus.BUSY, "restored");

            expect(text()).toContain("Your status is still Busy, as you left it.");
            expect(text()).toContain("Your camera and microphone are off.");
            expect(text()).not.toContain("Notifications and sounds are paused.");
        });

        it("stays out of the way with Escape without starting a wait: nothing was asked after a wait", () => {
            render(AvailabilityStatus.DO_NOT_DISTURB, "restored");

            window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));

            expect(applyTimedRules).not.toHaveBeenCalled();
            expect(closeChangeStatusConfirmationModal).toHaveBeenCalledOnce();
        });
    });
});
