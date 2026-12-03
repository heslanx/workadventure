// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import { get } from "svelte/store";
import { refreshPromptStore } from "../Stores/RefreshPromptStore";
import { toastStore } from "../Stores/ToastStoreSingleton";
import RefreshPrompt from "./RefreshPrompt.svelte";
import RefreshPendingToast from "./Toasts/RefreshPendingToast.svelte";

vi.mock("../Stores/ToastStoreSingleton", () => ({
    toastStore: { removeToast: vi.fn(), addToast: vi.fn() },
}));
vi.mock("../../i18n/i18n-svelte", async () => {
    const { readable } = await import("svelte/store");
    const path = (keys: string[]): unknown =>
        new Proxy((values?: unknown) => keys.join(".") + (values === undefined ? "" : JSON.stringify(values)), {
            get: (_target, key) => (typeof key === "string" ? path([...keys, key]) : undefined),
        });
    const LL = readable(path([]));
    return { LL, default: LL, locale: readable("en-US") };
});

describe("RefreshPrompt", () => {
    const target = document.createElement("div");
    let component: ReturnType<typeof mount> | undefined;
    const reload = vi.fn();
    const realLocation = window.location;
    let opener: HTMLTextAreaElement;

    beforeEach(() => {
        vi.useFakeTimers();
        Object.defineProperty(window, "location", { configurable: true, value: { ...realLocation, reload } });
        // jsdom has no layout: every element would count as hidden to the focus trap.
        vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList);
        document.body.append(target);
        opener = document.createElement("textarea");
        document.body.append(opener);
        opener.focus();
    });

    afterEach(async () => {
        const mounted = component;
        component = undefined;
        if (mounted) await unmount(mounted);
        target.replaceChildren();
        opener.remove();
        Object.defineProperty(window, "location", { configurable: true, value: realLocation });
        refreshPromptStore.set(undefined);
        vi.restoreAllMocks();
        vi.useRealTimers();
        reload.mockReset();
        vi.mocked(toastStore.addToast).mockReset();
    });

    function show(timeToRefresh = 30): void {
        refreshPromptStore.set({ timeToRefresh });
        component = mount(RefreshPrompt, { target });
        flushSync();
    }

    const dialog = (): HTMLElement => target.querySelector('[role="alertdialog"]') as HTMLElement;
    const notNow = (): HTMLButtonElement =>
        target.querySelector('[data-testid="refresh-prompt-not-now"]') as HTMLButtonElement;
    const reloadNowButton = (): HTMLButtonElement =>
        target.querySelector('[data-testid="refresh-prompt-reload-now"]') as HTMLButtonElement;
    const announcement = (): string =>
        target.querySelector('[data-testid="refresh-prompt-announcement"]')?.textContent?.trim() ?? "";
    const secondsShown = (): number =>
        Number(
            /"seconds":(\d+)/.exec(
                target.querySelector('[data-testid="refresh-prompt-countdown"]')?.textContent ?? "",
            )?.[1],
        );

    describe("dialog basics", () => {
        it("is a modal alert dialog with a title and a description", () => {
            show();

            expect(dialog().getAttribute("aria-modal")).toBe("true");
            const title = target.querySelector(`#${dialog().getAttribute("aria-labelledby")}`);
            expect(title?.textContent?.trim()).toBe("refreshPrompt.title");
            expect(target.querySelector(`#${dialog().getAttribute("aria-describedby")}`)).not.toBeNull();
        });

        it("moves the focus onto the safe answer, so a key typed as it opens cannot reload the page", () => {
            show();

            expect(document.activeElement).toBe(notNow());
        });

        it("gives the focus back to what the member was typing in when it goes", async () => {
            show();
            const mounted = component as ReturnType<typeof mount>;
            component = undefined;

            await unmount(mounted);

            expect(document.activeElement).toBe(opener);
        });

        it("keeps Tab inside: after the last button it comes back to the first", () => {
            show();
            reloadNowButton().focus();

            const tab = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
            reloadNowButton().dispatchEvent(tab);

            expect(tab.defaultPrevented).toBe(true);
            expect(document.activeElement).toBe(notNow());
        });
    });

    describe("the automatic reload", () => {
        it("reloads when the time is up, and not before", () => {
            show(30);

            vi.advanceTimersByTime(29_000);
            expect(reload).not.toHaveBeenCalled();
            vi.advanceTimersByTime(1_100);
            expect(reload).toHaveBeenCalledTimes(1);
        });

        it("counts down on screen", () => {
            show(30);
            expect(secondsShown()).toBe(30);

            vi.advanceTimersByTime(3_000);
            flushSync();

            expect(secondsShown()).toBe(27);
        });

        it("hides the ticking line from assistive technology and announces politely, twice in thirty seconds", () => {
            show(30);
            expect(target.querySelector('[data-testid="refresh-prompt-countdown"]')?.getAttribute("aria-hidden")).toBe(
                "true",
            );
            const status = target.querySelector('[data-testid="refresh-prompt-announcement"]');
            expect(status?.getAttribute("role")).toBe("status");
            expect(status?.getAttribute("aria-live")).toBe("polite");

            const spoken: string[] = [announcement()];
            for (let second = 1; second < 30; second++) {
                vi.advanceTimersByTime(1_000);
                flushSync();
                if (announcement() !== spoken[spoken.length - 1]) spoken.push(announcement());
            }

            expect(spoken).toHaveLength(2);
            expect(spoken[0]).toContain('"seconds":30');
            expect(spoken[1]).toContain('"seconds":10');
        });

        it("says it once when the whole wait is already short", () => {
            show(8);

            const spoken = new Set<string>([announcement()]);
            for (let second = 1; second < 8; second++) {
                vi.advanceTimersByTime(1_000);
                flushSync();
                spoken.add(announcement());
            }

            expect(spoken.size).toBe(1);
        });
    });

    describe("two ways out", () => {
        it("reloads at once from the primary button", () => {
            show();

            reloadNowButton().click();

            expect(reload).toHaveBeenCalledTimes(1);
        });

        it("cancels the automatic reload for this change when the member says not now", () => {
            show();

            notNow().click();
            vi.advanceTimersByTime(10 * 60 * 1000);

            expect(reload).not.toHaveBeenCalled();
        });

        it("takes the prompt off, which gives the game its keys back, and keeps a way to reload in a toast", () => {
            show();

            notNow().click();

            expect(get(refreshPromptStore)).toBeUndefined();
            expect(toastStore.addToast).toHaveBeenCalledWith(RefreshPendingToast, {}, "map-refresh-pending");
        });

        it("treats Escape as not now: closing it loses nothing", () => {
            show();

            window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
            vi.advanceTimersByTime(10 * 60 * 1000);

            expect(get(refreshPromptStore)).toBeUndefined();
            expect(reload).not.toHaveBeenCalled();
        });

        it("has no page-covering opaque background: the member still sees where they are", () => {
            show();

            expect(target.querySelector(".refresh")?.className).not.toMatch(/\bbg-contrast\b/);
            expect(target.querySelector(".refresh")?.className).not.toMatch(/\bh-dvh\b|\bw-screen\b/);
        });
    });
});
