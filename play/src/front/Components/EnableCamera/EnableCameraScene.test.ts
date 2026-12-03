// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import type { Writable } from "svelte/store";
import { loadLocale } from "../../../i18n/i18n-util.sync";
import { setLocale } from "../../../i18n/i18n-svelte";
import { endEntryFlow, joinEntryFlow } from "../EntryFlow/entryFlowSession";
import {
    cameraAccessDeniedStore,
    cameraAccessIssueStore,
    cameraListStore,
    localStreamStore,
} from "../../Stores/MediaStore";
import EnableCameraScene from "./EnableCameraScene.svelte";

// The camera and microphone screen: what it says about a device the browser blocks as against one the member turned
// off, the way back to the office when it was opened from there, and the step count and Back on the way in.

const { room, session, media } = vi.hoisted(() => ({
    room: { skipCameraPage: false },
    session: { inRoom: false, goToStartingMap: vi.fn() },
    media: {
        startBatch: vi.fn(),
        commitChanges: vi.fn(),
        enableWebcam: vi.fn(),
        disableWebcam: vi.fn(),
        enableMicrophone: vi.fn(),
        disableMicrophone: vi.fn(),
    },
}));

vi.mock("../../Phaser/Game/GameManager", () => {
    class GameSceneNotFoundError extends Error {}
    return {
        GameSceneNotFoundError,
        gameManager: {
            getCharacterTextureIds: () => [],
            getCurrentGameScene: () => {
                if (!session.inRoom) throw new GameSceneNotFoundError("Not the Game Scene");
                return {};
            },
            goToStartingMap: session.goToStartingMap,
            get currentStartedRoom() {
                return { ...room, backgroundColor: undefined, backgroundSceneImage: undefined, legals: {} };
            },
        },
    };
});
vi.mock("../../Phaser/Login/LoginScene", () => ({ LoginSceneName: "LoginScene", LoginScene: class {} }));
vi.mock("../../Phaser/Login/SelectCharacterScene", () => ({
    SelectCharacterSceneName: "SelectCharacterScene",
    SelectCharacterScene: class {},
}));
vi.mock("../../Phaser/Login/SelectCompanionScene", () => ({
    SelectCompanionSceneName: "SelectCompanionScene",
    SelectCompanionScene: class {},
}));
vi.mock("../../Phaser/Login/EnableCameraScene", () => ({
    EnableCameraSceneName: "EnableCameraScene",
    EnableCameraScene: class {},
}));
vi.mock("../../Connection/LocalUserStore", () => ({
    localUserStore: {
        getPreferredVideoInputDevice: () => undefined,
        getPreferredAudioInputDevice: () => undefined,
        setPreferredVideoInputDevice: vi.fn(),
        setPreferredAudioInputDevice: vi.fn(),
        setSpeakerDeviceId: vi.fn(),
    },
}));
vi.mock("../../Stores/MyMediaStore", async () => {
    const { writable } = await import("svelte/store");
    return { myCameraStore: writable(false), myMicrophoneStore: writable(false) };
});
vi.mock("../../WebRtc/AudioOutputManager", () => ({ playSpeakerTestSound: vi.fn() }));
vi.mock("../../Stores/MediaStore", async () => {
    const { writable } = await import("svelte/store");
    const visible = writable(true);
    return {
        requestedCameraDeviceIdStore: writable(undefined),
        requestedMicrophoneDeviceIdStore: writable(undefined),
        batchGetUserMediaStore: { startBatch: media.startBatch, commitChanges: media.commitChanges },
        cameraListStore: writable([]),
        microphoneListStore: writable([]),
        speakerListStore: writable([]),
        speakerSelectedStore: writable(undefined),
        localVolumeStore: writable(undefined),
        localStreamStore: writable({ type: "loading" }),
        requestedCameraState: { enableWebcam: media.enableWebcam, disableWebcam: media.disableWebcam },
        requestedMicrophoneState: {
            enableMicrophone: media.enableMicrophone,
            disableMicrophone: media.disableMicrophone,
        },
        cameraAccessDeniedStore: writable(false),
        cameraAccessIssueStore: writable(null),
        microphoneAccessDeniedStore: writable(false),
        microphoneAccessIssueStore: writable(null),
        deviceListStore: writable(undefined),
        enableCameraSceneVisibilityStore: {
            subscribe: visible.subscribe,
            hideEnableCameraScene: () => visible.set(false),
            showEnableCameraScene: () => visible.set(true),
        },
    };
});

describe("EnableCameraScene", () => {
    const target = document.createElement("div");
    const login = vi.fn();
    const scenes = {
        getScene: (key: string) => (key === "EnableCameraScene" ? { login } : {}),
        add: vi.fn(),
        run: vi.fn(),
        stop: vi.fn(),
        sleep: vi.fn(),
    };
    const game = { scene: scenes };
    let component: ReturnType<typeof mount> | undefined;

    const open = () => {
        component = mount(EnableCameraScene, { target, props: { game: game as never } });
        flushSync();
    };
    const state = (device: "camera" | "microphone") =>
        target.querySelector(`[data-testid=${device}-state]`)?.textContent?.replace(/\s+/g, " ").trim();
    // The microphone card comes first on the page, then the camera card.
    const radiogroup = (device: "camera" | "microphone") =>
        target.querySelectorAll<HTMLElement>("[role=radiogroup]")[device === "microphone" ? 0 : 1];
    const offRow = (device: "camera" | "microphone") => radiogroup(device).querySelector<HTMLElement>("[role=radio]");

    const cameraDenied = cameraAccessDeniedStore as unknown as Writable<boolean>;
    const cameras = cameraListStore as unknown as Writable<MediaDeviceInfo[]>;
    const stream = localStreamStore as unknown as Writable<{ type: string; stream?: MediaStream }>;

    beforeEach(() => {
        loadLocale("en-US");
        setLocale("en-US");
        endEntryFlow();
        room.skipCameraPage = false;
        session.inRoom = false;
        vi.clearAllMocks();
        cameraDenied.set(false);
        cameraAccessIssueStore.set(null);
        cameras.set([]);
        stream.set({ type: "loading" });
        document.body.appendChild(target);
    });

    const close = async () => {
        const mounted = component;
        component = undefined;
        target.innerHTML = "";
        if (mounted !== undefined) await unmount(mounted);
    };

    afterEach(async () => {
        await close();
        target.remove();
        endEntryFlow();
    });

    it("does not show a camera the browser blocks as one the member turned off", () => {
        cameraDenied.set(true);
        open();
        expect(state("camera")).toContain("Your browser blocked the camera for this site.");
        expect(offRow("camera")?.getAttribute("aria-checked")).toBe("false");
        expect(target.querySelector("[data-testid=camera-state] button")?.textContent?.trim()).toBe("Try again");
        // The microphone is untouched by the camera's block.
        expect(state("microphone")).not.toContain("blocked");
    });

    it("says the camera is off, and that the member did it, only after the member picks that row", () => {
        open();
        expect(state("camera")).toBe("");
        offRow("camera")?.click();
        flushSync();
        expect(state("camera")).toBe("You turned your camera off. Pick a camera to turn it on.");
        expect(offRow("camera")?.getAttribute("aria-checked")).toBe("true");
    });

    it("asks for the devices again when the member presses Try again", () => {
        cameraDenied.set(true);
        open();
        media.enableWebcam.mockClear();
        target.querySelector<HTMLButtonElement>("[data-testid=camera-state] button")?.click();
        expect(media.enableWebcam).toHaveBeenCalledOnce();
        expect(media.enableMicrophone).toHaveBeenCalled();
    });

    it("shows a way back to the office, working, when it was opened from the office", () => {
        session.inRoom = true;
        open();
        const back = target.querySelector<HTMLButtonElement>("button.enableCameraSceneBackToOffice");
        expect(back?.textContent?.trim()).toBe("Back to the office");
        expect(back?.classList.contains("hidden")).toBe(false);
        expect(target.querySelector("[data-testid=entry-back]")).toBeNull();
        expect(target.querySelector("[data-testid=entry-stepper]")).toBeNull();

        back?.click();
        expect(scenes.sleep).toHaveBeenCalledWith("EnableCameraScene");
        expect(session.goToStartingMap).toHaveBeenCalledOnce();
        expect(login).not.toHaveBeenCalled();
    });

    it("also goes back to the office on Escape, and only when it was opened from there", () => {
        session.inRoom = true;
        open();
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
        expect(session.goToStartingMap).toHaveBeenCalledOnce();
    });

    it("saves with the second button from the office and enters with it on the way in", async () => {
        session.inRoom = true;
        open();
        expect(target.querySelector("button.enableCameraSceneFormSubmit")?.textContent?.trim()).toBe("Save settings");
        await close();

        session.inRoom = false;
        open();
        expect(target.querySelector("button.enableCameraSceneFormSubmit")?.textContent?.trim()).toBe(
            "Enter the office",
        );
        expect(target.querySelector("button.enableCameraSceneBackToOffice")).toBeNull();
    });

    it("has no dead markup left: one submit, and no hidden anchor", () => {
        open();
        expect(target.querySelectorAll("button[type=submit]")).toHaveLength(1);
        expect(target.querySelector("a[href=traduction]")).toBeNull();
    });

    it("shows the step and a Back that turns the devices off and runs the screen before, on the way in", () => {
        joinEntryFlow("name", game);
        joinEntryFlow("avatar");
        open();
        expect(target.querySelector("[data-testid=entry-stepper-position]")?.textContent?.trim()).toBe("Step 3 of 3");
        media.disableWebcam.mockClear();

        target.querySelector<HTMLButtonElement>("[data-testid=entry-back]")?.click();
        expect(media.disableWebcam).toHaveBeenCalledOnce();
        expect(media.disableMicrophone).toHaveBeenCalledOnce();
        expect(scenes.stop).toHaveBeenCalledWith("EnableCameraScene");
        expect(scenes.run).toHaveBeenCalledWith("SelectCharacterScene");
    });

    it("says the check in one line on the way in, and not when it was opened from the office", async () => {
        open();
        expect(target.textContent).toContain("Check your camera and microphone before you enter.");
        await close();
        session.inRoom = true;
        open();
        expect(target.textContent).not.toContain("before you enter");
    });

    it("distinguishes blocked, missing, and failed camera preview states instead of staying stuck on loading", () => {
        cameras.set([
            { deviceId: "cam-1", groupId: "g1", kind: "videoinput", label: "Built-in Camera", toJSON: () => ({}) },
        ]);
        open();

        // Pick the listed camera while there is no live stream yet.
        const camRow = radiogroup("camera").querySelectorAll<HTMLElement>("[role=radio]")[1];
        camRow?.click();
        flushSync();

        expect(target.querySelector('[data-testid="camera-preview-state"]')?.getAttribute("data-camera-state")).toBe(
            "starting",
        );

        cameraDenied.set(true);
        flushSync();
        const blockedPreview = target.querySelector('[data-testid="camera-preview-state"]');
        expect(blockedPreview?.getAttribute("data-camera-state")).toBe("blocked-by-browser");
        expect(blockedPreview?.textContent?.trim()).toBe("Camera access blocked");

        cameraDenied.set(false);
        cameraAccessIssueStore.set("no_device");
        flushSync();
        const missingPreview = target.querySelector('[data-testid="camera-preview-state"]');
        expect(missingPreview?.getAttribute("data-camera-state")).toBe("missing");
        expect(missingPreview?.textContent?.trim()).toBe("No camera available");

        cameraAccessIssueStore.set(null);
        stream.set({ type: "error" });
        // Re-select cam-1 after stream error resets selectedCamera to verify failed state rendering.
        camRow?.click();
        flushSync();
        const failedPreview = target.querySelector('[data-testid="camera-preview-state"]');
        expect(failedPreview?.getAttribute("data-camera-state")).toBe("failed");
        expect(failedPreview?.textContent?.trim()).toBe("Camera unavailable");
    });
});
