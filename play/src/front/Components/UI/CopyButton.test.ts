// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import { loadLocale } from "../../../i18n/i18n-util.sync";
import { setLocale } from "../../../i18n/i18n-svelte";
import CopyButton from "./CopyButton.svelte";

describe("CopyButton", () => {
    const target = document.createElement("div");
    const writeText = vi.fn<(text: string) => Promise<void>>();
    let mounted: ReturnType<typeof mount> | undefined;

    beforeEach(() => {
        loadLocale("en-US");
        setLocale("en-US");
        vi.useFakeTimers();
        writeText.mockResolvedValue(undefined);
        Object.defineProperty(navigator, "clipboard", {
            value: { writeText },
            configurable: true,
        });
        vi.spyOn(console, "error").mockImplementation(() => {});
        document.body.appendChild(target);
    });

    afterEach(async () => {
        const current = mounted;
        mounted = undefined;
        if (current) await unmount(current);
        target.remove();
        Reflect.deleteProperty(navigator, "clipboard");
        vi.useRealTimers();
        vi.restoreAllMocks();
        vi.clearAllMocks();
    });

    it("copies text, announces politely, swaps icon with k-icon-pop, and resets after 2000ms", async () => {
        mounted = mount(CopyButton, {
            target,
            props: {
                text: "https://konclui.example/invite",
                label: "Copy link",
                copiedLabel: "Copied",
                dataTestId: "copy-btn",
                statusTestId: "copy-status",
            },
        });
        flushSync();

        const button = target.querySelector<HTMLButtonElement>('[data-testid="copy-btn"]');
        const status = target.querySelector<HTMLElement>('[data-testid="copy-status"]');
        expect(status?.getAttribute("aria-live")).toBe("polite");
        expect(button?.textContent).toContain("Copy link");

        button?.click();
        await vi.advanceTimersByTimeAsync(0);
        flushSync();

        expect(writeText).toHaveBeenCalledWith("https://konclui.example/invite");
        expect(button?.getAttribute("data-copied")).toBe("true");
        expect(button?.querySelector(".k-icon-pop")).not.toBeNull();
        expect(status?.textContent?.trim()).toBe("Copied");

        await vi.advanceTimersByTimeAsync(2000);
        flushSync();

        expect(button?.getAttribute("data-copied")).toBeNull();
        expect(status?.textContent?.trim()).toBe("");
    });

    it("announces failure and selects fallbackElement when clipboard fails", async () => {
        writeText.mockRejectedValueOnce(new Error("blocked"));
        const fallback = document.createElement("pre");
        fallback.textContent = "SECRET-KEY";
        document.body.appendChild(fallback);

        mounted = mount(CopyButton, {
            target,
            props: {
                text: "SECRET-KEY",
                failedLabel: "Copy failed",
                fallbackElement: fallback,
                dataTestId: "copy-btn",
                statusTestId: "copy-status",
            },
        });
        flushSync();

        target.querySelector<HTMLButtonElement>('[data-testid="copy-btn"]')?.click();
        await vi.advanceTimersByTimeAsync(0);
        flushSync();

        expect(target.querySelector('[data-testid="copy-status"]')?.textContent?.trim()).toBe("Copy failed");
        expect(window.getSelection()?.toString()).toBe("SECRET-KEY");
        fallback.remove();
    });
});
