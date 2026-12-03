import { describe, expect, it } from "vitest";
import type {
    BrowserFamily,
    MediaAccessDevice,
    MediaAccessDiagnosis,
    MediaAccessInput,
    PermissionReading,
} from "./MediaAccessDiagnosis";
import {
    accessStepsFor,
    canRequestAccess,
    devicesToHelp,
    diagnoseMediaAccess,
    isBlocked,
    isMobileUserAgent,
    parseBrowserFamily,
    permissionHelpScreenshot,
} from "./MediaAccessDiagnosis";

const ALL_KINDS: MediaDeviceKind[] = ["videoinput", "audioinput", "audiooutput"];

function input(overrides: Partial<MediaAccessInput> = {}): MediaAccessInput {
    return {
        device: "camera",
        permissions: { camera: "granted", microphone: "granted" },
        lastErrorName: undefined,
        deviceKinds: ALL_KINDS,
        secureContext: true,
        browser: "chrome",
        ...overrides,
    };
}

function permissionsOf(camera: PermissionReading, microphone: PermissionReading = camera) {
    return { camera, microphone };
}

describe("diagnoseMediaAccess", () => {
    const rows: { name: string; input: MediaAccessInput; expected: MediaAccessDiagnosis }[] = [
        { name: "all well", input: input(), expected: { status: "granted" } },
        {
            name: "granted, device list not read yet",
            input: input({ deviceKinds: undefined }),
            expected: { status: "granted" },
        },
        {
            name: "not asked yet",
            input: input({ permissions: permissionsOf("prompt") }),
            expected: { status: "prompt" },
        },
        {
            name: "not asked yet, device list not read yet",
            input: input({ permissions: permissionsOf("prompt"), deviceKinds: undefined }),
            expected: { status: "prompt" },
        },
        {
            name: "blocked in the browser",
            input: input({ permissions: permissionsOf("denied"), browser: "firefox" }),
            expected: { status: "denied-by-user", browser: "firefox" },
        },
        {
            name: "blocked in the browser, and the request failed with a refusal",
            input: input({ permissions: permissionsOf("denied"), lastErrorName: "NotAllowedError", browser: "edge" }),
            expected: { status: "denied-by-user", browser: "edge" },
        },
        {
            name: "blocked in the browser outranks a missing device",
            input: input({ permissions: permissionsOf("denied"), lastErrorName: "NotFoundError" }),
            expected: { status: "denied-by-user", browser: "chrome" },
        },
        {
            name: "only the asked device counts: microphone blocked, camera asked",
            input: input({ permissions: { camera: "granted", microphone: "denied" } }),
            expected: { status: "granted" },
        },
        {
            name: "only the asked device counts: microphone blocked, microphone asked",
            input: input({ device: "microphone", permissions: { camera: "granted", microphone: "denied" } }),
            expected: { status: "denied-by-user", browser: "chrome" },
        },
        {
            name: "refused while the browser says granted: the operating system",
            input: input({ lastErrorName: "NotAllowedError" }),
            expected: { status: "denied-by-system" },
        },
        {
            name: "the old refusal name counts too",
            input: input({ lastErrorName: "PermissionDeniedError" }),
            expected: { status: "denied-by-system" },
        },
        {
            name: "a security error counts as a refusal",
            input: input({ lastErrorName: "SecurityError" }),
            expected: { status: "denied-by-system" },
        },
        {
            name: "refused while the browser says prompt: dismissed, it asks again",
            input: input({ permissions: permissionsOf("prompt"), lastErrorName: "NotAllowedError" }),
            expected: { status: "prompt" },
        },
        {
            name: "refused while the browser says nothing: the browser's block",
            input: input({ permissions: permissionsOf(null), lastErrorName: "NotAllowedError", browser: "safari" }),
            expected: { status: "denied-by-user", browser: "safari" },
        },
        {
            name: "no device, said by the request",
            input: input({ lastErrorName: "NotFoundError" }),
            expected: { status: "no-device" },
        },
        {
            name: "no device, old name",
            input: input({ lastErrorName: "DevicesNotFoundError" }),
            expected: { status: "no-device" },
        },
        {
            name: "no device, said by the list",
            input: input({ deviceKinds: ["audioinput", "audiooutput"] }),
            expected: { status: "no-device" },
        },
        {
            name: "no device, said by an empty list before the prompt (not Safari)",
            input: input({ permissions: permissionsOf("prompt"), deviceKinds: [] }),
            expected: { status: "no-device" },
        },
        {
            name: "an empty list in Safari before the prompt says nothing",
            input: input({ permissions: permissionsOf("prompt"), deviceKinds: [], browser: "safari" }),
            expected: { status: "prompt" },
        },
        {
            name: "an empty list in Safari once granted is a missing device",
            input: input({ deviceKinds: [], browser: "safari" }),
            expected: { status: "no-device" },
        },
        {
            name: "the microphone is asked and only a camera is listed",
            input: input({ device: "microphone", deviceKinds: ["videoinput"] }),
            expected: { status: "no-device" },
        },
        {
            name: "the camera is asked and only a microphone is listed",
            input: input({ deviceKinds: ["audioinput"] }),
            expected: { status: "no-device" },
        },
        {
            name: "device in use",
            input: input({ lastErrorName: "NotReadableError" }),
            expected: { status: "device-in-use" },
        },
        {
            name: "device in use, whatever the permission says",
            input: input({ permissions: permissionsOf(null), lastErrorName: "NotReadableError" }),
            expected: { status: "device-in-use" },
        },
        {
            name: "page without HTTPS",
            input: input({ secureContext: false }),
            expected: { status: "insecure-context" },
        },
        {
            name: "page without HTTPS outranks a block",
            input: input({ secureContext: false, permissions: permissionsOf("denied") }),
            expected: { status: "insecure-context" },
        },
        {
            name: "another error: nothing is claimed",
            input: input({ lastErrorName: "AbortError" }),
            expected: { status: "unknown" },
        },
        {
            name: "another error outranks a granted permission",
            input: input({ lastErrorName: "OverconstrainedError" }),
            expected: { status: "unknown" },
        },
        {
            name: "the browser says nothing and nothing failed",
            input: input({ permissions: permissionsOf(null) }),
            expected: { status: "unknown" },
        },
        {
            name: "the browser says nothing, device missing from the list",
            input: input({ permissions: permissionsOf(null), deviceKinds: ["audioinput"] }),
            expected: { status: "no-device" },
        },
    ];

    it.each(rows)("$name", ({ input: given, expected }) => {
        expect(diagnoseMediaAccess(given)).toEqual(expected);
    });

    describe("every combination of what the browser reports", () => {
        const devices: MediaAccessDevice[] = ["camera", "microphone"];
        const permissions: PermissionReading[] = ["granted", "prompt", "denied", null];
        const errors = [
            undefined,
            "NotAllowedError",
            "PermissionDeniedError",
            "SecurityError",
            "NotFoundError",
            "DevicesNotFoundError",
            "NotReadableError",
            "AbortError",
            "",
        ];
        const lists: (readonly MediaDeviceKind[] | undefined)[] = [
            undefined,
            [],
            ["videoinput"],
            ["audioinput"],
            ALL_KINDS,
        ];
        const browsers: BrowserFamily[] = ["chrome", "edge", "firefox", "safari", "other"];

        const all: MediaAccessInput[] = [];
        for (const device of devices) {
            for (const own of permissions) {
                for (const other of permissions) {
                    for (const lastErrorName of errors) {
                        for (const deviceKinds of lists) {
                            for (const secureContext of [true, false]) {
                                for (const browser of browsers) {
                                    all.push({
                                        device,
                                        permissions:
                                            device === "camera"
                                                ? { camera: own, microphone: other }
                                                : { camera: other, microphone: own },
                                        lastErrorName,
                                        deviceKinds,
                                        secureContext,
                                        browser,
                                    });
                                }
                            }
                        }
                    }
                }
            }
        }

        it("answers every combination with one of the eight statuses and never throws", () => {
            const statuses = new Set(all.map((each) => diagnoseMediaAccess(each).status));
            expect([...statuses].sort()).toEqual(
                [
                    "denied-by-system",
                    "denied-by-user",
                    "device-in-use",
                    "granted",
                    "insecure-context",
                    "no-device",
                    "prompt",
                    "unknown",
                ].sort(),
            );
        });

        it("an insecure page is always insecure-context", () => {
            for (const each of all.filter((one) => !one.secureContext)) {
                expect(diagnoseMediaAccess(each)).toEqual({ status: "insecure-context" });
            }
        });

        it("a block on the asked device is always the user's block, with the browser", () => {
            for (const each of all.filter((one) => one.secureContext && one.permissions[one.device] === "denied")) {
                expect(diagnoseMediaAccess(each)).toEqual({ status: "denied-by-user", browser: each.browser });
            }
        });

        it("the other device's permission never changes the answer", () => {
            for (const each of all) {
                const flipped: MediaAccessInput = {
                    ...each,
                    permissions:
                        each.device === "camera"
                            ? { ...each.permissions, microphone: "denied" }
                            : { ...each.permissions, camera: "denied" },
                };
                expect(diagnoseMediaAccess(flipped)).toEqual(diagnoseMediaAccess(each));
            }
        });

        it("denied-by-system only follows a refusal while the browser says granted", () => {
            for (const each of all) {
                const result = diagnoseMediaAccess(each);
                if (result.status !== "denied-by-system") continue;
                expect(each.permissions[each.device]).toBe("granted");
                expect(["NotAllowedError", "PermissionDeniedError", "SecurityError"]).toContain(each.lastErrorName);
            }
        });

        it("granted never follows a failed request", () => {
            for (const each of all) {
                if (diagnoseMediaAccess(each).status === "granted") expect(each.lastErrorName).toBeUndefined();
            }
        });
    });
});

describe("what a diagnosis allows", () => {
    const every: MediaAccessDiagnosis[] = [
        { status: "granted" },
        { status: "prompt" },
        { status: "denied-by-user", browser: "chrome" },
        { status: "denied-by-system" },
        { status: "no-device" },
        { status: "device-in-use" },
        { status: "insecure-context" },
        { status: "unknown" },
    ];

    it.each([
        ["granted", true, false, undefined],
        ["prompt", true, false, undefined],
        ["denied-by-user", false, true, "chrome"],
        ["denied-by-system", false, true, "system"],
        ["no-device", true, true, undefined],
        ["device-in-use", true, true, undefined],
        ["insecure-context", false, true, "https"],
        ["unknown", true, false, undefined],
    ])("%s: request %s, blocked %s, steps %s", (status, request, blocked, steps) => {
        const diagnosis = every.find((one) => one.status === status);
        if (diagnosis === undefined) throw new Error(`no row for ${status}`);
        expect(canRequestAccess(diagnosis)).toBe(request);
        expect(isBlocked(diagnosis)).toBe(blocked);
        expect(accessStepsFor(diagnosis)).toBe(steps);
    });

    it("gives the steps of the browser the block was read in", () => {
        const browsers: BrowserFamily[] = ["chrome", "edge", "firefox", "safari", "other"];
        for (const browser of browsers) {
            expect(accessStepsFor({ status: "denied-by-user", browser })).toBe(browser);
        }
    });
});

describe("devicesToHelp", () => {
    const camera = (diagnosis: MediaAccessDiagnosis) => ({ device: "camera" as const, diagnosis });
    const microphone = (diagnosis: MediaAccessDiagnosis) => ({ device: "microphone" as const, diagnosis });

    it("keeps the blocked devices and leaves out the one that works", () => {
        const blocked = camera({ status: "denied-by-user", browser: "chrome" });
        expect(devicesToHelp([blocked, microphone({ status: "granted" })])).toEqual([blocked]);
    });

    it("keeps both when both are blocked, whatever the cause", () => {
        const entries = [camera({ status: "no-device" }), microphone({ status: "denied-by-system" })];
        expect(devicesToHelp(entries)).toEqual(entries);
    });

    it("prefers a block to a prompt that has not come yet", () => {
        const blocked = microphone({ status: "device-in-use" });
        expect(devicesToHelp([camera({ status: "prompt" }), blocked])).toEqual([blocked]);
    });

    it("falls back to the devices that wait for the prompt", () => {
        const waiting = camera({ status: "prompt" });
        expect(devicesToHelp([waiting, microphone({ status: "granted" })])).toEqual([waiting]);
    });

    it("is empty when every device works or nobody can tell", () => {
        expect(devicesToHelp([camera({ status: "granted" }), microphone({ status: "unknown" })])).toEqual([]);
    });
});

describe("parseBrowserFamily", () => {
    it.each<[string, BrowserFamily, string]>([
        [
            "chrome",
            "chrome",
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        ],
        [
            "chrome on Android",
            "chrome",
            "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36",
        ],
        [
            "edge",
            "edge",
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0",
        ],
        [
            "edge on Android",
            "edge",
            "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36 EdgA/126.0.0.0",
        ],
        ["firefox", "firefox", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:127.0) Gecko/20100101 Firefox/127.0"],
        [
            "safari on a Mac",
            "safari",
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15",
        ],
        [
            "safari on an iPhone",
            "safari",
            "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
        ],
        [
            "chrome on an iPhone",
            "other",
            "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.0.0 Mobile/15E148 Safari/604.1",
        ],
        [
            "firefox on an iPhone",
            "other",
            "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/127.0 Mobile/15E148 Safari/605.1.15",
        ],
        [
            "opera",
            "other",
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 OPR/111.0.0.0",
        ],
        [
            "samsung internet",
            "other",
            "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36",
        ],
        ["an unknown agent", "other", "SomeCrawler/1.0"],
        ["an empty agent", "other", ""],
    ])("%s", (_name, family, userAgent) => {
        expect(parseBrowserFamily(userAgent)).toBe(family);
    });
});

describe("isMobileUserAgent", () => {
    it.each([
        ["Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/126.0.0.0 Mobile Safari/537.36", true],
        ["Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) Version/17.5 Mobile/15E148 Safari/604.1", true],
        ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/126.0.0.0 Safari/537.36", false],
    ])("%s", (userAgent, mobile) => {
        expect(isMobileUserAgent(userAgent)).toBe(mobile);
    });
});

describe("permissionHelpScreenshot", () => {
    it("gives Chrome the Chrome picture only in a language it exists in", () => {
        expect(permissionHelpScreenshot("chrome", "fr-FR", false)).toBe(
            "/resources/help-setting-camera-permission/fr-FR-chrome.png",
        );
        expect(permissionHelpScreenshot("chrome", "de-DE", false)).toBe(
            "/resources/help-setting-camera-permission/de-DE-chrome.png",
        );
    });

    it("never shows an English picture to a pt-BR reader, and never a Firefox picture for Chrome", () => {
        for (const browser of ["chrome", "edge", "firefox", "safari", "other"] as const) {
            expect(permissionHelpScreenshot(browser, "pt-BR", false)).toBeUndefined();
        }
        expect(permissionHelpScreenshot("chrome", "en-US", false)).toBeUndefined();
    });

    it("gives Firefox its picture in English only", () => {
        expect(permissionHelpScreenshot("firefox", "en-US", false)).toBe(
            "/resources/help-setting-camera-permission/en-US-firefox.png",
        );
        expect(permissionHelpScreenshot("firefox", "fr-FR", false)).toBeUndefined();
    });

    it("has no picture of Edge, Safari or another browser", () => {
        for (const browser of ["edge", "safari", "other"] as const) {
            expect(permissionHelpScreenshot(browser, "fr-FR", false)).toBeUndefined();
            expect(permissionHelpScreenshot(browser, "en-US", false)).toBeUndefined();
        }
    });

    it("has no picture of a phone's browser", () => {
        expect(permissionHelpScreenshot("chrome", "fr-FR", true)).toBeUndefined();
    });
});
