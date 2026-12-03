// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { get } from "svelte/store";
import {
    cameraAccessIssueStore,
    microphoneAccessIssueStore,
    requestedCameraState,
    requestedMicrophoneState,
} from "../../../src/front/Stores/MediaStore";
import { createMediaAccessDiagnosisStore } from "../../../src/front/Stores/MediaAccessDiagnosisStore";
import type { MediaAccessDiagnosis } from "../../../src/front/WebRtc/MediaAccessDiagnosis";

// Link seam: the Phaser game. Without it, importing MediaStore first reaches GameScene through OnboardingStore,
// and GameScene's stores read MediaStore's exports before MediaStore has finished loading.
vi.mock("../../../src/front/Phaser/Game/GameManager", () => ({
    gameManager: { getCurrentGameScene: () => undefined },
}));

// The browser's permission state per device. MediaStatusStore queries it when something first subscribes, then
// follows its change events, so it must exist before the imports.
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

const FIREFOX_MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:127.0) Gecko/20100101 Firefox/127.0";

describe("createMediaAccessDiagnosisStore", () => {
    const unsubscribers: (() => void)[] = [];

    // Subscribes until the test ends, as a mounted component does, then lets the browser answer the permission query
    // that a first subscriber starts.
    async function diagnosisOf(device: "camera" | "microphone"): Promise<() => MediaAccessDiagnosis> {
        const store = createMediaAccessDiagnosisStore(device);
        unsubscribers.push(store.subscribe(() => {}));
        await new Promise((resolve) => {
            setTimeout(resolve, 0);
        });
        return () => get(store);
    }

    beforeEach(() => {
        vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue(FIREFOX_MAC);
    });

    afterEach(() => {
        for (const unsubscribe of unsubscribers.splice(0)) unsubscribe();
        vi.restoreAllMocks();
        Reflect.deleteProperty(window, "isSecureContext");
        cameraAccessIssueStore.set(null);
        microphoneAccessIssueStore.set(null);
        requestedCameraState.enableWebcam();
        requestedMicrophoneState.enableMicrophone();
        browserPermissions.camera.change("prompt");
        browserPermissions.microphone.change("prompt");
        localStorage.clear();
    });

    it("says a block in the browser, with the browser it was read in", async () => {
        const camera = await diagnosisOf("camera");
        browserPermissions.camera.change("denied");

        expect(camera()).toEqual({ status: "denied-by-user", browser: "firefox" });
    });

    it("keeps the two devices apart", async () => {
        const camera = await diagnosisOf("camera");
        const microphone = await diagnosisOf("microphone");

        browserPermissions.camera.change("denied");
        browserPermissions.microphone.change("granted");
        cameraAccessIssueStore.set("no_device");

        expect(camera().status).toBe("denied-by-user");
        expect(microphone().status).toBe("granted");
    });

    it("says that nothing was refused while the browser waits to be asked", async () => {
        const camera = await diagnosisOf("camera");

        expect(camera()).toEqual({ status: "prompt" });
    });

    it("reads a refusal that the user dismissed as a prompt that comes again", async () => {
        const camera = await diagnosisOf("camera");
        browserPermissions.camera.change("prompt");
        cameraAccessIssueStore.set("permission_denied");

        expect(camera()).toEqual({ status: "prompt" });
    });

    it("does not count a refusal the user lifted since, once the browser says granted", async () => {
        const camera = await diagnosisOf("camera");
        browserPermissions.camera.change("granted");
        cameraAccessIssueStore.set("permission_denied");

        expect(camera()).toEqual({ status: "granted" });
    });

    it.each([
        ["no_device", "no-device"],
        ["device_in_use", "device-in-use"],
    ] as const)("maps the recorded cause %s to %s", async (issue, status) => {
        browserPermissions.camera.change("granted");
        const camera = await diagnosisOf("camera");
        cameraAccessIssueStore.set(issue);

        expect(camera()).toEqual({ status });
    });

    it("says the page has no secure connection", async () => {
        Object.defineProperty(window, "isSecureContext", { configurable: true, value: false });
        const camera = await diagnosisOf("camera");

        expect(camera()).toEqual({ status: "insecure-context" });
    });
});
