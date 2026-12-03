// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, tick, unmount } from "svelte";
import { get } from "svelte/store";
import { loadLocale } from "../../../../src/i18n/i18n-util.sync";
import { setLocale } from "../../../../src/i18n/i18n-svelte";
import {
    cameraAccessIssueStore,
    microphoneAccessIssueStore,
    requestedCameraState,
    requestedMicrophoneState,
} from "../../../../src/front/Stores/MediaStore";
import { popupStore } from "../../../../src/front/Stores/PopupStore";
import HelpCameraSettingsPopup from "../../../../src/front/Components/HelpSettings/HelpCameraSettingsPopup.svelte";

// Link seam: the Phaser game. Without it, importing MediaStore first reaches GameScene through OnboardingStore,
// and GameScene's stores read MediaStore's exports before MediaStore has finished loading.
vi.mock("../../../../src/front/Phaser/Game/GameManager", () => ({
    gameManager: { getCurrentGameScene: () => undefined },
}));

// The browser's permission state per device. MediaStatusStore queries it once, when the module graph loads (the help
// store subscribes at load), then follows its change events, so it must exist before the imports.
const browserPermissions = vi.hoisted(() => {
    class FakePermissionStatus extends EventTarget {
        state: PermissionState = "prompt";

        change(state: PermissionState): void {
            this.state = state;
            this.dispatchEvent(new Event("change"));
        }
    }
    const statuses = { camera: new FakePermissionStatus(), microphone: new FakePermissionStatus() };
    Object.defineProperty(navigator, "permissions", {
        configurable: true,
        value: { query: ({ name }: { name: "camera" | "microphone" }) => Promise.resolve(statuses[name]) },
    });
    return statuses;
});

const CHROME_MAC =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

const POPUP_ID = "cameraAccessDenied";

describe("HelpCameraSettingsPopup", () => {
    let target: HTMLElement;
    let popup: ReturnType<typeof mount> | undefined;

    beforeEach(async () => {
        loadLocale("en-US");
        setLocale("en-US");
        vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue(CHROME_MAC);
        // jsdom cannot animate: with reduced motion asked, the popup's entrance is instant, as it is for a reader who
        // asked the system for it.
        Object.defineProperty(window, "matchMedia", {
            configurable: true,
            writable: true,
            value: (query: string) => ({
                matches: true,
                media: query,
                addEventListener: () => {},
                removeEventListener: () => {},
            }),
        });
        // The permission query that the help store started at load answers in a microtask.
        await new Promise((resolve) => {
            setTimeout(resolve, 0);
        });
        requestedCameraState.disableWebcam();
        requestedMicrophoneState.disableMicrophone();
        target = document.createElement("div");
        document.body.appendChild(target);
    });

    afterEach(async () => {
        const mounted = popup;
        popup = undefined;
        if (mounted) await unmount(mounted);
        target.remove();
        vi.restoreAllMocks();
        Reflect.deleteProperty(window, "isSecureContext");
        Reflect.deleteProperty(window, "matchMedia");
        cameraAccessIssueStore.set(null);
        microphoneAccessIssueStore.set(null);
        requestedCameraState.enableWebcam();
        requestedMicrophoneState.enableMicrophone();
        browserPermissions.camera.change("prompt");
        browserPermissions.microphone.change("prompt");
        popupStore.clearActions();
        localStorage.clear();
    });

    function show(): HTMLElement {
        popup = mount(HelpCameraSettingsPopup, { target });
        flushSync();
        return target;
    }

    function button(testId: "help-camera-allow" | "help-camera-continue"): HTMLButtonElement {
        const found = target.querySelector(`[data-testid="${testId}"]`);
        if (!(found instanceof HTMLButtonElement)) throw new Error(`No ${testId} button`);
        return found;
    }

    async function click(element: HTMLElement): Promise<void> {
        element.click();
        flushSync();
        await tick();
        await tick();
    }

    function block(device: "camera" | "microphone" | "both"): void {
        if (device !== "microphone") browserPermissions.camera.change("denied");
        if (device !== "camera") browserPermissions.microphone.change("denied");
    }

    const steps = () => target.querySelector('[data-testid="media-access-steps"]');

    describe("the two buttons", () => {
        beforeEach(() => {
            block("both");
        });

        it("makes allowing the one primary button, and continuing without a quiet one, with no danger red", () => {
            show();
            const allow = button("help-camera-allow");
            const proceed = button("help-camera-continue");

            expect(allow.classList).toContain("btn-primary");
            expect(allow.classList).not.toContain("btn-border");
            expect(allow.classList).not.toContain("btn-ghost");
            expect(proceed.classList).toContain("btn-ghost");
            expect(proceed.classList).not.toContain("btn-primary");
            expect(target.querySelectorAll(".btn-primary")).toHaveLength(1);
            expect(target.querySelector(".btn-danger, .btn-success")).toBeNull();
        });

        it("keeps the wording, and puts the primary button first in the keyboard order", () => {
            show();
            const allow = button("help-camera-allow");
            const proceed = button("help-camera-continue");

            expect(allow.textContent?.trim()).toBe("Allow camera and microphone");
            expect(proceed.textContent?.trim()).toBe("Continue without camera and microphone");
            expect(allow.compareDocumentPosition(proceed) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
            expect([...target.querySelectorAll("button")]).toEqual([allow, proceed]);
        });

        it("gives both a target of 44 px", () => {
            show();

            expect(button("help-camera-allow").classList).toContain("min-h-11");
            expect(button("help-camera-continue").classList).toContain("min-h-11");
        });

        it("closes on the quiet button, and on Escape, which is the same thing", async () => {
            const remove = vi.spyOn(popupStore, "removePopup");
            show();

            await click(button("help-camera-continue"));
            expect(remove).toHaveBeenCalledWith(POPUP_ID);

            remove.mockClear();
            target
                .querySelector("form")
                ?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
            expect(remove).toHaveBeenCalledWith(POPUP_ID);
        });

        it("leaves the devices as they were when it closes", async () => {
            show();

            await click(button("help-camera-continue"));

            expect(get(requestedCameraState)).toBe(false);
            expect(get(requestedMicrophoneState)).toBe(false);
        });

        it("does not close on another key", () => {
            const remove = vi.spyOn(popupStore, "removePopup");
            show();

            target
                .querySelector("form")
                ?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));

            expect(remove).not.toHaveBeenCalled();
        });
    });

    describe("when the browser blocked the site", () => {
        it("says the cause at once, and keeps the steps for the click on Allow", () => {
            block("both");
            show();

            expect(target.textContent).toContain("Your browser blocked the camera on this site.");
            expect(target.textContent).toContain("Your browser blocked the microphone on this site.");
            expect(steps()).toBeNull();
        });

        it("explains that the browser will not ask again and shows the steps of this browser, instead of asking", async () => {
            block("both");
            show();

            await click(button("help-camera-allow"));

            expect(steps()?.textContent).toContain("The browser does not ask again after a block.");
            expect(steps()?.querySelector("[data-steps]")?.getAttribute("data-steps")).toBe("chrome");
            expect(steps()?.textContent).toContain("Next to Camera and Microphone, choose Allow.");
            expect(get(requestedCameraState)).toBe(false);
            expect(get(requestedMicrophoneState)).toBe(false);
        });

        it("moves the focus to the steps, and answers a second click the same way", async () => {
            block("both");
            show();

            await click(button("help-camera-allow"));
            expect(document.activeElement).toBe(steps());

            button("help-camera-allow").focus();
            await click(button("help-camera-allow"));
            expect(document.activeElement).toBe(steps());
            expect(target.querySelectorAll('[data-testid="media-access-steps"]')).toHaveLength(1);
        });

        it("is about the camera only when only the camera is blocked", async () => {
            block("camera");
            browserPermissions.microphone.change("granted");
            show();

            expect(target.querySelector("h2")?.textContent?.trim()).toBe("Camera access needed");
            expect(button("help-camera-allow").textContent?.trim()).toBe("Allow camera");
            expect(button("help-camera-continue").textContent?.trim()).toBe("Continue without camera");
            expect(target.textContent).not.toContain("microphone on this site");

            await click(button("help-camera-allow"));
            expect(get(requestedMicrophoneState)).toBe(false);
        });

        it("is about the microphone only when only the microphone is blocked", () => {
            block("microphone");
            browserPermissions.camera.change("granted");
            show();

            expect(target.querySelector("h2")?.textContent?.trim()).toBe("Microphone access needed");
            expect(button("help-camera-allow").textContent?.trim()).toBe("Allow microphone");
            expect(button("help-camera-continue").textContent?.trim()).toBe("Continue without microphone");
        });

        it("names the popup by its title", () => {
            block("both");
            show();

            const group = target.querySelector("form");
            const title = target.querySelector("h2");
            expect(group?.getAttribute("aria-labelledby")).toBe(title?.id);
        });
    });

    describe("when nothing was refused yet", () => {
        it("asks for the devices on Allow, so that the browser's own prompt appears, and shows no steps", async () => {
            browserPermissions.camera.change("prompt");
            browserPermissions.microphone.change("prompt");
            show();

            expect(target.textContent).toContain("You must allow camera access in your browser.");
            expect(target.textContent).toContain("You must allow microphone access in your browser.");

            await click(button("help-camera-allow"));

            expect(get(requestedCameraState)).toBe(true);
            expect(get(requestedMicrophoneState)).toBe(true);
            expect(steps()).toBeNull();
        });
    });

    describe("when the page has no secure connection", () => {
        it("says so and gives the step, without asking", async () => {
            Object.defineProperty(window, "isSecureContext", { configurable: true, value: false });
            show();

            expect(target.textContent).toContain("without a secure connection (no HTTPS)");

            await click(button("help-camera-allow"));

            expect(steps()?.querySelector("[data-steps]")?.getAttribute("data-steps")).toBe("https");
            expect(get(requestedCameraState)).toBe(false);
        });
    });

    describe("when the camera is missing", () => {
        beforeEach(() => {
            browserPermissions.camera.change("granted");
            browserPermissions.microphone.change("granted");
            cameraAccessIssueStore.set("no_device");
        });

        it("says it, and asks again on Allow, which is the retry that can work", async () => {
            show();

            expect(target.textContent).toContain("does not see any camera you can use");

            await click(button("help-camera-allow"));

            expect(get(requestedCameraState)).toBe(true);
            expect(get(requestedMicrophoneState)).toBe(false);
            expect(steps()).toBeNull();
        });

        it("leaves by itself once the camera it asked for works", async () => {
            const remove = vi.spyOn(popupStore, "removePopup");
            show();
            await click(button("help-camera-allow"));
            expect(remove).not.toHaveBeenCalled();

            cameraAccessIssueStore.set(null);
            flushSync();
            await tick();

            expect(remove).toHaveBeenCalledWith(POPUP_ID);
        });

        it("stays when nobody asked, even if the cause goes away", async () => {
            const remove = vi.spyOn(popupStore, "removePopup");
            show();

            cameraAccessIssueStore.set(null);
            flushSync();
            await tick();

            expect(remove).not.toHaveBeenCalled();
        });
    });

    describe("when the microphone is in use and the camera is blocked", () => {
        it("asks again for the microphone only, and shows the steps for the camera", async () => {
            browserPermissions.camera.change("denied");
            browserPermissions.microphone.change("granted");
            microphoneAccessIssueStore.set("device_in_use");
            show();

            await click(button("help-camera-allow"));

            expect(get(requestedMicrophoneState)).toBe(true);
            expect(get(requestedCameraState)).toBe(false);
            expect(steps()?.querySelector("[data-steps]")?.getAttribute("data-steps")).toBe("chrome");
        });
    });
});
