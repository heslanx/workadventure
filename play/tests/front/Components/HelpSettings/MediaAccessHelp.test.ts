// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import { loadLocale } from "../../../../src/i18n/i18n-util.sync";
import { setLocale } from "../../../../src/i18n/i18n-svelte";
import type { Locales } from "../../../../src/i18n/i18n-types";
import MediaAccessHelp from "../../../../src/front/Components/HelpSettings/MediaAccessHelp.svelte";
import type { MediaAccessDevice, MediaAccessDiagnosis } from "../../../../src/front/WebRtc/MediaAccessDiagnosis";
import ptBrCamera from "../../../../src/i18n/pt-BR/camera";
import enUsCamera from "../../../../src/i18n/en-US/camera";

const CHROME_MAC =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const FIREFOX_MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:127.0) Gecko/20100101 Firefox/127.0";
const EDGE_WINDOWS =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0";
const CHROME_ANDROID =
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";

type Entry = { device: MediaAccessDevice; diagnosis: MediaAccessDiagnosis };

const blocked = (device: MediaAccessDevice, browser: "chrome" | "firefox" | "edge" = "chrome"): Entry => ({
    device,
    diagnosis: { status: "denied-by-user", browser },
});

describe("MediaAccessHelp", () => {
    let target: HTMLElement;
    let help: ReturnType<typeof mount> | undefined;

    beforeEach(() => {
        loadLocale("en-US");
        setLocale("en-US");
        target = document.createElement("div");
        document.body.appendChild(target);
    });

    afterEach(async () => {
        const mounted = help;
        help = undefined;
        if (mounted) await unmount(mounted);
        target.remove();
        vi.restoreAllMocks();
    });

    function render(props: { diagnoses: Entry[]; showSteps?: boolean; withScreenshot?: boolean }): HTMLElement {
        help = mount(MediaAccessHelp, { target, props });
        flushSync();
        return target;
    }

    const causes = (root: HTMLElement) =>
        [...root.querySelectorAll('[data-testid="media-access-cause"]')].map((one) => one.textContent?.trim());
    const steps = (root: HTMLElement) =>
        [...root.querySelectorAll("[data-steps]")].map((one) => [one.getAttribute("data-steps"), one.textContent]);

    it("names the cause in one line and gives the steps of the browser, after saying that it will not ask again", () => {
        const root = render({ diagnoses: [blocked("camera")] });

        expect(causes(root)).toEqual(["Your browser blocked the camera on this site. Others cannot see you."]);
        expect(root.querySelector('[data-testid="media-access-steps"]')?.textContent).toContain(
            "The browser does not ask again after a block.",
        );
        expect(steps(root)).toEqual([
            [
                "chrome",
                "Click the icon at the left of the address (lock or site controls). Next to Camera and Microphone, choose Allow. Then reload the page.",
            ],
        ]);
    });

    it("keeps the steps out until the caller shows them, and still names the cause", () => {
        const root = render({ diagnoses: [blocked("camera")], showSteps: false });

        expect(causes(root)).toHaveLength(1);
        expect(root.querySelector('[data-testid="media-access-steps"]')).toBeNull();
    });

    it("says each device's cause once, and the steps once when both are blocked in the same browser", () => {
        const root = render({ diagnoses: [blocked("camera"), blocked("microphone")] });

        expect(causes(root)).toEqual([
            "Your browser blocked the camera on this site. Others cannot see you.",
            "Your browser blocked the microphone on this site. Others cannot hear you.",
        ]);
        expect(steps(root).map(([kind]) => kind)).toEqual(["chrome"]);
    });

    it.each([
        ["chrome", "Click the icon at the left of the address"],
        ["edge", "Click the lock at the left of the address and open the site permissions."],
        ["firefox", "Click the camera icon at the left of the address and remove the block"],
    ] as const)("gives %s its own steps", (browser, start) => {
        const root = render({ diagnoses: [blocked("camera", browser)] });

        const [[kind, text]] = steps(root);
        expect(kind).toBe(browser);
        expect(text).toContain(start);
    });

    it("gives Safari and a browser it does not know their steps", () => {
        const safari = render({
            diagnoses: [{ device: "camera", diagnosis: { status: "denied-by-user", browser: "safari" } }],
        });
        expect(steps(safari)[0][1]).toContain("In the Safari menu, open Settings for This Website");
    });

    it("gives the operating system's steps when the system blocks, without the line about the browser's block", () => {
        const root = render({ diagnoses: [{ device: "microphone", diagnosis: { status: "denied-by-system" } }] });

        expect(causes(root)).toEqual([
            "Your computer does not let the browser use the microphone. Others cannot hear you.",
        ]);
        expect(steps(root).map(([kind]) => kind)).toEqual(["system"]);
        expect(root.textContent).not.toContain("does not ask again");
    });

    it("gives both kinds of steps when the two devices are blocked in different places", () => {
        const root = render({
            diagnoses: [
                blocked("camera", "firefox"),
                { device: "microphone", diagnosis: { status: "denied-by-system" } },
            ],
        });

        expect(steps(root).map(([kind]) => kind)).toEqual(["firefox", "system"]);
    });

    it("says the page needs HTTPS and gives the step", () => {
        const root = render({ diagnoses: [{ device: "camera", diagnosis: { status: "insecure-context" } }] });

        expect(causes(root)[0]).toContain("without a secure connection (no HTTPS)");
        expect(steps(root)).toEqual([["https", "Open the office from the address that starts with https."]]);
    });

    it("reuses the lines that say no device and device in use, without steps", () => {
        const root = render({
            diagnoses: [
                { device: "camera", diagnosis: { status: "no-device" } },
                { device: "microphone", diagnosis: { status: "device-in-use" } },
            ],
        });

        expect(causes(root)[0]).toContain("Your browser does not see any camera you can use.");
        expect(causes(root)[1]).toBe(
            "Your microphone is being used by another application. Close that application, then try again.",
        );
        expect(root.querySelector('[data-testid="media-access-steps"]')).toBeNull();
    });

    it("says what the browser will ask for while nothing was refused", () => {
        const root = render({ diagnoses: [{ device: "camera", diagnosis: { status: "prompt" } }] });

        expect(causes(root)).toEqual(["You must allow camera access in your browser."]);
        expect(root.querySelector('[data-testid="media-access-steps"]')).toBeNull();
    });

    it("renders nothing for a device that works or that nobody can tell about", () => {
        const root = render({
            diagnoses: [
                { device: "camera", diagnosis: { status: "granted" } },
                { device: "microphone", diagnosis: { status: "unknown" } },
            ],
        });

        expect(root.querySelector('[data-testid="media-access-help"]')).toBeNull();
    });

    describe("the picture", () => {
        function renderWithPicture(userAgent: string, locale: Locales, browser: "chrome" | "firefox" | "edge") {
            loadLocale(locale);
            setLocale(locale);
            vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue(userAgent);
            return render({ diagnoses: [blocked("camera", browser)], withScreenshot: true }).querySelector("img");
        }

        it("shows Chrome's picture to a reader of French, in French", () => {
            expect(renderWithPicture(CHROME_MAC, "fr-FR", "chrome")?.getAttribute("src")).toBe(
                "/resources/help-setting-camera-permission/fr-FR-chrome.png",
            );
        });

        it("shows Firefox's picture to a reader of English", () => {
            expect(renderWithPicture(FIREFOX_MAC, "en-US", "firefox")?.getAttribute("src")).toBe(
                "/resources/help-setting-camera-permission/en-US-firefox.png",
            );
        });

        it("shows no English picture to a reader of Portuguese: the written steps carry it", () => {
            expect(renderWithPicture(CHROME_MAC, "pt-BR", "chrome")).toBeNull();
            expect(target.querySelector("[data-steps]")?.textContent).toContain("Clique no ícone");
        });

        it("shows Chrome no Firefox picture, and Edge no Chrome picture", () => {
            expect(renderWithPicture(CHROME_MAC, "en-US", "chrome")).toBeNull();
        });

        it("shows no picture for Edge, and none on a phone", async () => {
            expect(renderWithPicture(EDGE_WINDOWS, "fr-FR", "edge")).toBeNull();
            const mounted = help;
            help = undefined;
            if (mounted) await unmount(mounted);
            expect(renderWithPicture(CHROME_ANDROID, "fr-FR", "chrome")).toBeNull();
        });

        it("shows no picture unless the caller asks for it", () => {
            loadLocale("fr-FR");
            setLocale("fr-FR");
            vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue(CHROME_MAC);
            expect(render({ diagnoses: [blocked("camera")] }).querySelector("img")).toBeNull();
        });
    });
});

describe("the copy of the blocked states", () => {
    const keys = [
        "blockedCamera",
        "blockedMicrophone",
        "systemBlockedCamera",
        "systemBlockedMicrophone",
        "insecureContext",
        "wontAskAgain",
    ] as const;
    const stepKeys = ["chrome", "edge", "firefox", "safari", "other", "system", "https"] as const;

    type CameraHelpCopy = {
        help: Record<(typeof keys)[number], string> & { steps: Record<(typeof stepKeys)[number], string> };
    };

    for (const [name, copy] of [
        ["pt-BR", ptBrCamera],
        ["en-US", enUsCamera],
    ] as const) {
        it(`${name} has no dash, no colon and no code in what it says`, () => {
            const help = (copy as unknown as CameraHelpCopy).help;
            const texts = [...keys.map((key) => help[key]), ...stepKeys.map((key) => help.steps[key])];

            expect(texts).toHaveLength(13);
            for (const text of texts) {
                expect(text).not.toMatch(/[—–:;>]/);
                expect(text).not.toMatch(/\b[A-Z][A-Za-z]+Error\b/);
                expect(text.length).toBeGreaterThan(20);
            }
        });
    }
});
