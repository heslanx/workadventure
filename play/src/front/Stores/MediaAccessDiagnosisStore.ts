import type { Readable } from "svelte/store";
import { derived } from "svelte/store";
import { diagnoseMediaAccess, parseBrowserFamily } from "../WebRtc/MediaAccessDiagnosis";
import type { MediaAccessDevice, MediaAccessDiagnosis } from "../WebRtc/MediaAccessDiagnosis";
import { cameraPermissionStateStore, microphonePermissionStateStore } from "./MediaStatusStore";
import {
    cameraAccessDeniedStore,
    cameraAccessIssueStore,
    deviceListStore,
    microphoneAccessDeniedStore,
    microphoneAccessIssueStore,
} from "./MediaStore";
import type { MediaAccessIssue } from "./MediaStore";

/**
 * The error name that MediaStore's record of a failed request stands for. MediaStore keeps only the issue it
 * classified (MediaAccessIssue), not the error, and it already decides whether a refusal still counts (blocked
 * below), so the diagnosis reads that decision instead of repeating it: a refusal that no longer counts, because the
 * user lifted the block since, is no error at all.
 */
function lastErrorNameOf(blocked: boolean, issue: MediaAccessIssue | null): string | undefined {
    if (blocked) return "NotAllowedError";
    if (issue === "no_device") return "NotFoundError";
    if (issue === "device_in_use") return "NotReadableError";
    return undefined;
}

/**
 * Why one device does not work, as diagnoseMediaAccess says it, from the stores the media pipeline already fills.
 *
 * A function and not a constant, on purpose: MediaStore imports the help popup, which imports this module, so nothing
 * here may read MediaStore while the modules load. Call it while a component initialises and subscribe with `$`.
 * Reading the device list starts the browser's device enumeration, which the pipeline does anyway.
 */
export function createMediaAccessDiagnosisStore(device: MediaAccessDevice): Readable<MediaAccessDiagnosis> {
    const blockedStore = device === "camera" ? cameraAccessDeniedStore : microphoneAccessDeniedStore;
    const issueStore = device === "camera" ? cameraAccessIssueStore : microphoneAccessIssueStore;
    const browser = parseBrowserFamily(navigator.userAgent);
    // Every browser that has the property answers a boolean. An environment without it is not an insecure page.
    const secureContext = globalThis.isSecureContext !== false;

    return derived(
        [cameraPermissionStateStore, microphonePermissionStateStore, blockedStore, issueStore, deviceListStore],
        ([camera, microphone, blocked, issue, devices]) =>
            diagnoseMediaAccess({
                device,
                permissions: { camera, microphone },
                lastErrorName: lastErrorNameOf(blocked, issue),
                deviceKinds: devices?.map((one) => one.kind),
                secureContext,
                browser,
            }),
    );
}
