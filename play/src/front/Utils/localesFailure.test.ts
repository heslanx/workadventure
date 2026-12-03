// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as LocalesModule from "./locales";

const { mocks } = vi.hoisted(() => ({
    mocks: {
        loadLocaleAsync: vi.fn<(locale: string) => Promise<void>>(),
        setLocale: vi.fn<(locale: string) => void>(),
        setLanguage: vi.fn<(locale: string) => void>(),
    },
}));

vi.mock("../../i18n/i18n-util.async", () => ({ loadLocaleAsync: mocks.loadLocaleAsync }));
vi.mock("../../i18n/i18n-svelte", () => ({ setLocale: mocks.setLocale }));
vi.mock("../Enum/EnvironmentVariable", () => ({ FALLBACK_LOCALE: "en-US", MAX_USERNAME_LENGTH: 20 }));
vi.mock("../Connection/LocalUserStore", () => ({
    languageKey: "language",
    localUserStore: { getLanguage: () => undefined, setLanguage: mocks.setLanguage },
}));

type Locales = typeof LocalesModule;

describe("locale loading that fails", () => {
    let locales: Locales;

    beforeEach(async () => {
        // `localeDetector` keeps its promise in the module: a fresh module is a fresh page.
        vi.resetModules();
        locales = await import("./locales");
        document.documentElement.lang = "en-US";
        document.documentElement.dir = "ltr";
    });

    afterEach(() => {
        vi.clearAllMocks();
        vi.resetAllMocks();
    });

    describe("localeDetector", () => {
        it("tries again on the next call after a failure, so a retry can succeed", async () => {
            mocks.loadLocaleAsync
                .mockRejectedValueOnce(new TypeError("Failed to fetch dynamically imported module"))
                .mockResolvedValueOnce(undefined);

            await expect(locales.localeDetector()).rejects.toThrow("Failed to fetch dynamically imported module");
            await expect(locales.localeDetector()).resolves.toBeUndefined();

            expect(mocks.loadLocaleAsync).toHaveBeenCalledTimes(2);
            expect(mocks.setLocale).toHaveBeenCalledTimes(1);
        });

        it("keeps a success: the locale is loaded once however many callers ask", async () => {
            mocks.loadLocaleAsync.mockResolvedValue(undefined);

            await Promise.all([locales.localeDetector(), locales.localeDetector()]);
            await locales.localeDetector();

            expect(mocks.loadLocaleAsync).toHaveBeenCalledTimes(1);
        });

        it("shares one attempt between callers that ask while it is still running", async () => {
            let fail: (error: Error) => void = () => {};
            mocks.loadLocaleAsync.mockReturnValueOnce(
                new Promise<void>((_resolve, reject) => {
                    fail = reject;
                }),
            );

            const first = locales.localeDetector();
            const second = locales.localeDetector();
            fail(new Error("offline"));

            await expect(first).rejects.toThrow("offline");
            await expect(second).rejects.toThrow("offline");
            expect(mocks.loadLocaleAsync).toHaveBeenCalledTimes(1);
        });

        it("raises no unhandled rejection of its own when the failure is reported by the caller", async () => {
            const unhandled = vi.fn();
            process.on("unhandledRejection", unhandled);
            mocks.loadLocaleAsync.mockRejectedValueOnce(new Error("offline"));

            await expect(locales.localeDetector()).rejects.toThrow("offline");
            await new Promise<void>((resolve) => {
                setTimeout(resolve, 0);
            });

            process.off("unhandledRejection", unhandled);
            expect(unhandled).not.toHaveBeenCalled();
        });
    });

    describe("setCurrentLocale", () => {
        it("saves the language once its texts have loaded", async () => {
            const order: string[] = [];
            mocks.loadLocaleAsync.mockImplementation(() => {
                order.push("load");
                return Promise.resolve();
            });
            mocks.setLanguage.mockImplementation(() => {
                order.push("save");
            });

            await locales.setCurrentLocale("pt-BR");

            expect(order).toEqual(["load", "save"]);
            expect(mocks.setLocale).toHaveBeenCalledWith("pt-BR");
            expect(document.documentElement.lang).toBe("pt-BR");
        });

        it("saves nothing and changes nothing when the texts do not load", async () => {
            mocks.loadLocaleAsync.mockRejectedValueOnce(new Error("offline"));

            await expect(locales.setCurrentLocale("ar-SA")).rejects.toThrow("offline");

            expect(mocks.setLanguage).not.toHaveBeenCalled();
            expect(mocks.setLocale).not.toHaveBeenCalled();
            expect(document.documentElement.lang).toBe("en-US");
            expect(document.documentElement.dir).toBe("ltr");
        });
    });
});
