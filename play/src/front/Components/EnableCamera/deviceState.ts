/**
 * What the camera and microphone screen says about one device, from what the browser and the media pipeline report.
 *
 * Two steps, both pure. `accessOf` reads the reports into the question "may the page use this device, and if not,
 * why"; `deviceState` adds what the member chose on this screen. A device the browser refuses and a device the member
 * turned off both deliver no stream: the screen must not show them the same way.
 */

/** The same vocabulary as the media access diagnosis. */
export type DeviceAccess =
    | "granted"
    | "prompt"
    | "denied-by-user"
    | "denied-by-system"
    | "no-device"
    | "device-in-use"
    | "insecure-context"
    | "unknown";

export interface BrowserDeviceReport {
    /** The Permissions API: null when the browser does not say. */
    permission: "granted" | "prompt" | "denied" | null;
    /** MediaStore's `cameraAccessDeniedStore` or `microphoneAccessDeniedStore`: a block that still holds. */
    blocked: boolean;
    /** The cause MediaStore recorded for the last request that failed. */
    issue: "permission_denied" | "no_device" | "device_in_use" | null;
    /** Whether the device list, once it was read, holds a device of this kind. Undefined until it is read. */
    listed: boolean | undefined;
    secureContext: boolean;
}

export function accessOf(report: BrowserDeviceReport): DeviceAccess {
    if (!report.secureContext) return "insecure-context";
    if (report.permission === "denied") return "denied-by-user";
    // A refusal while the browser says "granted" was made below the browser, by the operating system.
    if (report.blocked) return report.permission === "granted" ? "denied-by-system" : "denied-by-user";
    if (report.issue === "no_device") return "no-device";
    if (report.issue === "device_in_use") return "device-in-use";
    // Safari lists nothing before the permission is granted: an empty list proves nothing until then.
    if (report.listed === false && report.permission === "granted") return "no-device";
    if (report.permission === "granted") return "granted";
    if (report.permission === "prompt") return "prompt";
    return "unknown";
}

export type DeviceStateId =
    | "on"
    | "starting"
    | "chosen-off"
    | "waiting"
    | "blocked-by-browser"
    | "blocked-by-system"
    | "missing"
    | "busy"
    | "insecure"
    | "failed";

export interface DeviceState {
    id: DeviceStateId;
    /** Asking again is a useful click: the cause can be fixed from here, or it may have passed. */
    canRetry: boolean;
    /** "Turn off" is the member's own pick. Only then may that row read as the selected one. */
    offChosen: boolean;
}

export interface DeviceStateInput {
    access: DeviceAccess;
    /** The device delivers a stream now. */
    streaming: boolean;
    /** The member picked "turn off" for this device on this screen. */
    chosenOff: boolean;
    /** The request for the device failed and the cause is not one of the known ones. */
    failed: boolean;
}

export function deviceState({ access, streaming, chosenOff, failed }: DeviceStateInput): DeviceState {
    const state = (id: DeviceStateId, canRetry = false, offChosen = false): DeviceState => ({
        id,
        canRetry,
        offChosen,
    });
    if (chosenOff) return state("chosen-off", false, true);
    switch (access) {
        case "insecure-context":
            return state("insecure");
        case "denied-by-user":
            return state("blocked-by-browser", true);
        case "denied-by-system":
            return state("blocked-by-system", true);
        case "no-device":
            return state("missing", true);
        case "device-in-use":
            return state("busy", true);
        default:
            break;
    }
    if (streaming) return state("on");
    if (access === "prompt") return state("waiting");
    if (failed) return state("failed", true);
    return state("starting");
}
