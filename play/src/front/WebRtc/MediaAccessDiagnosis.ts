/**
 * Why the camera or the microphone does not work, read once from what the browser reports.
 *
 * Pure on purpose: no DOM, no store, no import. Upstream components and the Koncluí shell both import it, and the
 * caller reads the browser (see Stores/MediaAccessDiagnosisStore.ts for the stores' side of it).
 */

export type MediaAccessDevice = "camera" | "microphone";

/** A family whose "allow the camera" steps differ. Anything else gets the generic steps. */
export type BrowserFamily = "chrome" | "edge" | "firefox" | "safari" | "other";

/** What the Permissions API says for one device. `null`: the browser does not say (or the query is not supported). */
export type PermissionReading = "granted" | "prompt" | "denied" | null;

export interface MediaAccessInput {
    /** The device to diagnose. A request that fails is read against the device it asked for. */
    device: MediaAccessDevice;
    permissions: Readonly<Record<MediaAccessDevice, PermissionReading>>;
    /** The `name` of the error the last getUserMedia call of this device failed with, if that call failed. */
    lastErrorName: string | undefined;
    /** The `kind` of every entry of enumerateDevices(), or undefined while the list has not been read. */
    deviceKinds: readonly MediaDeviceKind[] | undefined;
    secureContext: boolean;
    browser: BrowserFamily;
}

export type MediaAccessDiagnosis =
    /** The browser lets the page use the device. */
    | { status: "granted" }
    /** Nothing was refused: asking now shows the browser's own prompt. */
    | { status: "prompt" }
    /** The user, or a policy, blocked the site in the browser. The browser does not ask again. */
    | { status: "denied-by-user"; browser: BrowserFamily }
    /** The browser allows the site, but the operating system's privacy setting refuses the browser. */
    | { status: "denied-by-system" }
    /** The browser sees no such device. */
    | { status: "no-device" }
    /** Another application holds the device. */
    | { status: "device-in-use" }
    /** The page was not opened over HTTPS, so the browser offers no camera or microphone to it. */
    | { status: "insecure-context" }
    /** Something else failed, or the browser tells too little. Say nothing about the cause. */
    | { status: "unknown" };

type FailureKind = "refused" | "missing" | "busy" | "other";

// The same names, with the same meaning, as classifyMediaAccessError in Stores/MediaStore.ts.
function classifyErrorName(name: string): FailureKind {
    if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") return "refused";
    if (name === "NotFoundError" || name === "DevicesNotFoundError") return "missing";
    if (name === "NotReadableError") return "busy";
    return "other";
}

/**
 * Whether a device list that was read proves the device is missing. Safari lists nothing until the user has answered
 * the prompt, so there an empty list says nothing before the permission is granted.
 */
function listShowsNoDevice(
    device: MediaAccessDevice,
    deviceKinds: readonly MediaDeviceKind[] | undefined,
    permission: PermissionReading,
    browser: BrowserFamily,
): boolean {
    if (deviceKinds === undefined) return false;
    const wanted: MediaDeviceKind = device === "camera" ? "videoinput" : "audioinput";
    if (deviceKinds.includes(wanted)) return false;
    return permission === "granted" || browser !== "safari";
}

/**
 * The cause, in order of what rules out everything below it: no secure connection, a block in the browser, a failed
 * request (refused, no device, device taken, other), a device list without the device, and last the permission.
 *
 * A request refused while the browser says "granted" was refused below the browser, by the operating system. One
 * refused while the browser says "prompt" was dismissed, and the browser asks again. One refused while the browser
 * does not say (permission null) reads as the user's block: the steps for the browser are the first thing to try.
 */
export function diagnoseMediaAccess(input: MediaAccessInput): MediaAccessDiagnosis {
    const { device, permissions, lastErrorName, deviceKinds, secureContext, browser } = input;
    if (!secureContext) return { status: "insecure-context" };

    const permission = permissions[device];
    if (permission === "denied") return { status: "denied-by-user", browser };

    if (lastErrorName !== undefined) {
        switch (classifyErrorName(lastErrorName)) {
            case "refused":
                if (permission === "granted") return { status: "denied-by-system" };
                if (permission === "prompt") return { status: "prompt" };
                return { status: "denied-by-user", browser };
            case "missing":
                return { status: "no-device" };
            case "busy":
                return { status: "device-in-use" };
            case "other":
                return { status: "unknown" };
        }
    }

    if (listShowsNoDevice(device, deviceKinds, permission, browser)) return { status: "no-device" };
    if (permission === "granted") return { status: "granted" };
    if (permission === "prompt") return { status: "prompt" };
    return { status: "unknown" };
}

/** Whether a request for the device can still work, so that asking is a useful click. */
export function canRequestAccess(diagnosis: MediaAccessDiagnosis): boolean {
    return (
        diagnosis.status !== "denied-by-user" &&
        diagnosis.status !== "denied-by-system" &&
        diagnosis.status !== "insecure-context"
    );
}

/** Whether something stops the device now, as opposed to a device that works, a prompt still to come, or no news. */
export function isBlocked(diagnosis: MediaAccessDiagnosis): boolean {
    return diagnosis.status !== "granted" && diagnosis.status !== "prompt" && diagnosis.status !== "unknown";
}

/** Which written steps fix the diagnosis, if steps can: the browser's own, the operating system's, or HTTPS. */
export type MediaAccessStepsKind = BrowserFamily | "system" | "https";

export function accessStepsFor(diagnosis: MediaAccessDiagnosis): MediaAccessStepsKind | undefined {
    switch (diagnosis.status) {
        case "denied-by-user":
            return diagnosis.browser;
        case "denied-by-system":
            return "system";
        case "insecure-context":
            return "https";
        default:
            return undefined;
    }
}

/**
 * The devices a help surface talks about: the ones something blocks, else the ones that still wait for the prompt,
 * else none. A device that works, or that nobody can tell about, is left out.
 */
export function devicesToHelp<T extends { diagnosis: MediaAccessDiagnosis }>(entries: readonly T[]): T[] {
    const blocked = entries.filter((entry) => isBlocked(entry.diagnosis));
    if (blocked.length > 0) return blocked;
    return entries.filter((entry) => entry.diagnosis.status === "prompt");
}

/**
 * The browser family of a user agent. Browsers that wrap Safari's engine on iOS (Chrome, Firefox, Edge) and the
 * Chromium browsers that move the settings (Opera, Samsung, Vivaldi, Yandex, DuckDuckGo) are "other": the steps of
 * the family they look like would send the user to a menu they do not have.
 */
export function parseBrowserFamily(userAgent: string): BrowserFamily {
    if (/\b(?:CriOS|FxiOS|EdgiOS|OPiOS)\//.test(userAgent)) return "other";
    if (/\b(?:Edg|EdgA|Edge)\//.test(userAgent)) return "edge";
    if (/\b(?:OPR|Opera|SamsungBrowser|YaBrowser|Vivaldi|DuckDuckGo)\b/.test(userAgent)) return "other";
    if (/\bFirefox\//.test(userAgent)) return "firefox";
    if (/\b(?:Chrome|Chromium)\//.test(userAgent)) return "chrome";
    if (/\bVersion\/[\d.]+.*\bSafari\//.test(userAgent)) return "safari";
    return "other";
}

export function isMobileUserAgent(userAgent: string): boolean {
    return /\b(?:Android|iPhone|iPad|iPod)\b/.test(userAgent);
}

// A picture is shown only when it shows this browser in this language. Add a row when a screenshot exists.
const PERMISSION_SCREENSHOTS: Readonly<Partial<Record<BrowserFamily, Readonly<Record<string, string>>>>> = {
    chrome: {
        "fr-FR": "/resources/help-setting-camera-permission/fr-FR-chrome.png",
        "de-DE": "/resources/help-setting-camera-permission/de-DE-chrome.png",
    },
    firefox: {
        "en-US": "/resources/help-setting-camera-permission/en-US-firefox.png",
    },
};

/**
 * The screenshot of the browser's permission control in the user's language, or undefined: the written steps are
 * better than a picture of another browser or in another language. The pictures are of desktop browsers.
 */
export function permissionHelpScreenshot(browser: BrowserFamily, locale: string, mobile: boolean): string | undefined {
    if (mobile) return undefined;
    return PERMISSION_SCREENSHOTS[browser]?.[locale];
}
