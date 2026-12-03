// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import { handleOpenMenuEvent, settingsSubMenuTargetStore } from "../../../Stores/MenuStore";
import { registerSettingsOpener } from "../../../ExternalModule/ClientExtensionPoints";
import MediaSettingsPanel from "./MediaSettingsPanel.svelte";

// The gear beside the microphone opens "settings": upstream's menu on its microphone view with no extension, and the
// extension's own screen once one registered it.

vi.mock("../../../../i18n/i18n-svelte", async () => {
    const { readable } = await import("svelte/store");
    const path = (keys: string[]): unknown =>
        new Proxy(() => keys.join("."), {
            get: (_target, key) => (typeof key === "string" ? path([...keys, key]) : undefined),
        });
    const LL = readable(path([]));
    return { LL, default: LL, locale: readable("en-US") };
});
vi.mock("../../../Stores/MediaStore", async () => {
    const { writable } = await import("svelte/store");
    const requested = () => Object.assign(writable(false), { enableWebcam: vi.fn(), disableWebcam: vi.fn() });
    return {
        cameraListStore: writable([]),
        microphoneListStore: writable([]),
        speakerListStore: writable([]),
        requestedCameraDeviceIdStore: writable(undefined),
        requestedCameraState: requested(),
        requestedMicrophoneDeviceIdStore: writable(undefined),
        requestedMicrophoneState: Object.assign(writable(false), {
            enableMicrophone: vi.fn(),
            disableMicrophone: vi.fn(),
        }),
        speakerSelectedStore: writable(undefined),
        silentStore: writable(false),
        usedCameraDeviceIdStore: writable(undefined),
        usedMicrophoneDeviceIdStore: writable(undefined),
        cameraAccessIssueStore: writable(undefined),
        microphoneAccessIssueStore: writable(undefined),
        cameraAccessDeniedStore: writable(false),
        microphoneAccessDeniedStore: writable(false),
        devicesNotLoaded: writable(false),
        rawLocalStreamStore: writable({ type: "error" }),
        mediaStreamConstraintsStore: writable({ video: false, audio: false }),
    };
});
vi.mock("../../../Stores/MediaStatusStore", async () => {
    const { writable } = await import("svelte/store");
    return { cameraPermissionStateStore: writable("granted"), microphonePermissionStateStore: writable("granted") };
});
vi.mock("../../../Stores/AudioOutputStore", () => ({ speakerSelectionSupported: false }));
vi.mock("../../../WebRtc/AudioOutputManager", () => ({ playSpeakerTestSound: vi.fn() }));
vi.mock("../../../Administration/AnalyticsClient", () => ({ analyticsClient: { trackAdminEvent: vi.fn() } }));
vi.mock("../../../Connection/LocalUserStore", () => ({ localUserStore: {} }));
vi.mock("../../../Stores/NoiseSuppressionStore", async () => {
    const { writable } = await import("svelte/store");
    return {
        noiseSuppressionEnabledStore: Object.assign(writable(false), { setEnabled: vi.fn() }),
        noiseSuppressionStateStore: writable({ status: "idle" }),
    };
});
vi.mock("../../../Stores/MenuStore", async () => {
    const { writable } = await import("svelte/store");
    return {
        handleOpenMenuEvent: vi.fn(),
        settingsSubMenuTargetStore: writable<string | undefined>(undefined),
        SubMenusInterface: { settings: "settings" },
    };
});
vi.mock("../../../Stores/HelpSettingsStore", () => ({ showHelpCameraSettings: vi.fn() }));

describe("the gear beside the microphone", () => {
    const target = document.createElement("div");
    let panel: ReturnType<typeof mount> | undefined;
    const onsettingsopened = vi.fn();
    const toggle = document.createElement("button");

    function gear(): HTMLButtonElement {
        const found = target.querySelector<HTMLButtonElement>('[data-testid="microphone-settings-button"]');
        if (found === null) throw new Error("the gear was not drawn");
        return found;
    }

    beforeEach(() => {
        toggle.setAttribute("data-testid", "media-settings-toggle-button");
        document.body.append(toggle, target);
        onsettingsopened.mockClear();
        vi.mocked(handleOpenMenuEvent).mockClear();
        panel = mount(MediaSettingsPanel, { target, props: { onsettingsopened } });
        flushSync();
    });

    afterEach(async () => {
        const mounted = panel;
        panel = undefined;
        if (mounted) await unmount(mounted);
        toggle.remove();
        target.remove();
        target.replaceChildren();
    });

    // The first test runs while nothing is registered: the port has no way back to empty, and each test file has its
    // own copy of the module.
    it("opens upstream's settings menu on its microphone view while no extension registered a screen", () => {
        gear().click();

        let view: string | undefined;
        settingsSubMenuTargetStore.subscribe((value) => (view = value))();
        expect(view).toBe("microphone");
        expect(handleOpenMenuEvent).toHaveBeenCalledExactlyOnceWith("settings");
        expect(onsettingsopened).toHaveBeenCalledTimes(1);
    });

    it("opens the extension's screen on the microphone, with the popover's button for the focus, and not upstream's menu", () => {
        const opener = vi.fn();
        registerSettingsOpener(opener);

        gear().click();

        expect(opener).toHaveBeenCalledExactlyOnceWith({ pane: "microphone", from: toggle });
        expect(handleOpenMenuEvent).not.toHaveBeenCalled();
        expect(onsettingsopened).toHaveBeenCalledTimes(1);
    });
});
