// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import { ErrorScreenMessage } from "@workadventure/messages";
import { loadLocale } from "../../../i18n/i18n-util.sync";
import { setLocale } from "../../../i18n/i18n-svelte";
import { errorScreenStore, type ErrorScreenState } from "../../Stores/ErrorScreenStore";
import ErrorScreen from "./ErrorScreen.svelte";

const { session, logout } = vi.hoisted(() => ({
    session: { connected: undefined as undefined | { set: (value: boolean) => void } },
    logout: vi.fn(),
}));
vi.mock("../../Phaser/Game/GameManager", () => ({ gameManager: { currentStartedRoom: undefined } }));
vi.mock("../../Connection/ConnectionManager", () => ({ connectionManager: { logout } }));
vi.mock("../../Stores/MenuStore", async () => {
    const { writable } = await import("svelte/store");
    const userIsConnected = writable(true);
    session.connected = userIsConnected;
    return { userIsConnected };
});

const reconnecting = () =>
    ErrorScreenMessage.fromPartial({ type: "reconnecting", code: "reconnecting", title: "Connecting..." });
const unauthorized = () =>
    ErrorScreenMessage.fromPartial({
        type: "unauthorized",
        code: "EXPIRED",
        title: "Session expired",
        buttonTitle: "Sign in",
    });
const generic = () => ({
    ...ErrorScreenMessage.fromPartial({ type: "error", code: "INTERNAL_ERROR" }),
    clientErrorKind: "generic" as const,
    technicalDetails: "TypeError. x is not a function",
});
const serverError = () =>
    ErrorScreenMessage.fromPartial({
        type: "error",
        code: "WORLD_CLOSED",
        title: "This world is closed",
        subtitle: "Opens at 9 am",
        details: "Line one\nLine two",
    });
const retry = (timeToRetry: number) =>
    ErrorScreenMessage.fromPartial({
        type: "retry",
        code: "WORLD_FULL",
        details: "Trying again in {time} s",
        timeToRetry,
        canRetryManual: true,
        buttonTitle: "Retry",
    });

describe("ErrorScreen", () => {
    const target = document.createElement("div");
    const reload = vi.fn();
    let component: ReturnType<typeof mount> | undefined;

    const button = (testId: string) => target.querySelector<HTMLButtonElement>(`button[data-testid="${testId}"]`);
    const show = (error: ErrorScreenState) => {
        errorScreenStore.setError(error);
        flushSync();
    };

    beforeEach(() => {
        loadLocale("en-US");
        setLocale("en-US");
        vi.useFakeTimers();
        vi.stubGlobal("location", { reload });
        session.connected?.set(true);
        document.body.appendChild(target);
    });

    afterEach(async () => {
        const mounted = component;
        component = undefined;
        if (mounted) await unmount(mounted);
        target.remove();
        errorScreenStore.delete();
        vi.useRealTimers();
        vi.unstubAllGlobals();
        vi.clearAllMocks();
    });

    function open(error: ErrorScreenState) {
        errorScreenStore.setError(error);
        component = mount(ErrorScreen, { target });
        flushSync();
    }

    it("logs out, instead of reloading, when 'reconnecting' becomes 'unauthorized' while the screen is open", () => {
        open(reconnecting());

        show(unauthorized());
        button("error-screen-recovery")?.click();

        expect(logout).toHaveBeenCalledTimes(1);
        expect(reload).not.toHaveBeenCalled();
    });

    it("starts the countdown of a 'retry' that arrives while the screen is open, and reloads at its end", () => {
        open(reconnecting());

        show(retry(3000));
        expect(target.textContent).toContain("Trying again in 3 s");

        vi.advanceTimersByTime(1000);
        flushSync();
        expect(target.textContent).toContain("Trying again in 2 s");

        vi.advanceTimersByTime(2000);
        expect(reload).toHaveBeenCalledTimes(1);
    });

    it("restarts the countdown when another 'retry' replaces the first, and reloads once", () => {
        open(retry(3000));
        vi.advanceTimersByTime(2000);

        show(retry(5000));
        expect(target.textContent).toContain("Trying again in 5 s");

        vi.advanceTimersByTime(4000);
        expect(reload).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1000);
        expect(reload).toHaveBeenCalledTimes(1);
        vi.advanceTimersByTime(10000);
        expect(reload).toHaveBeenCalledTimes(1);
    });

    it("stops the countdown when the error is replaced by one without a countdown, and when the screen closes", async () => {
        open(retry(2000));
        show(unauthorized());
        vi.advanceTimersByTime(5000);
        expect(reload).not.toHaveBeenCalled();

        show(retry(2000));
        const mounted = component;
        component = undefined;
        if (mounted) await unmount(mounted);
        vi.advanceTimersByTime(5000);
        expect(reload).not.toHaveBeenCalled();
    });

    describe("look", () => {
        const accentButtons = () => target.querySelectorAll('button[class~="bg-(--k-accent)"]');

        it("draws the recovery action as the one accent button and 'log out' as the quiet one", () => {
            open(unauthorized());

            const recovery = button("error-screen-recovery");
            const logoutButton = button("error-screen-logout");
            expect(recovery?.textContent?.trim()).toBe("Sign in");
            expect(logoutButton?.className).not.toContain("bg-(--k-accent)");
            expect(logoutButton?.className).toContain("bg-transparent");
            expect(accentButtons()).toHaveLength(1);
            expect(accentButtons()[0]).toBe(recovery);
        });

        it("has one accent button for an error too, and it reloads", () => {
            open(generic());

            expect(accentButtons()).toHaveLength(1);
            expect(accentButtons()[0]?.textContent?.trim()).toBe("Reload the page");
            (accentButtons()[0] as HTMLButtonElement).click();
            expect(reload).toHaveBeenCalledTimes(1);
        });

        it("is on the shell's tokens: no upstream backdrop, no pixel font, no GIF", () => {
            open(generic());

            const main = target.querySelector("main");
            expect(main?.className).toContain("bg-(image:--k-page-backdrop)");
            expect(main?.className).not.toContain("bg-contrast");
            expect(main?.hasAttribute("style")).toBe(false);
            expect(target.querySelector("img")).toBeNull();
            expect(target.innerHTML).not.toContain("Press Start");
            expect(target.innerHTML).not.toContain(".gif");
        });

        it("is the centred empty-state block: icon, title, paragraph, actions, details, in that order", () => {
            open(generic());

            const column = target.querySelector("main > div");
            const children = Array.from(column?.children ?? []).map((child) =>
                child.matches("details")
                    ? "details"
                    : child.querySelector('[data-testid="error-screen-recovery"]')
                      ? "actions"
                      : child.querySelector("h1")
                        ? "text"
                        : child.querySelector("svg")
                          ? "icon"
                          : "?",
            );
            expect(children).toEqual(["icon", "text", "actions", "details"]);
            expect(column?.className).toContain("max-w-[26.25rem]");
            expect(column?.className).toContain("text-center");
        });

        it("keeps room for 200 % text and a 320 px screen: buttons grow, the column scrolls, nothing is fixed in height", () => {
            open(unauthorized());

            const main = target.querySelector("main");
            expect(main?.className).toContain("overflow-y-auto");
            expect(target.querySelector("main > div")?.className).toContain("min-h-full");
            expect(target.querySelector("main > div")?.className).toContain("w-full");
            for (const control of Array.from(target.querySelectorAll("button, summary"))) {
                const classes = control.className.split(/\s+/);
                expect(classes).not.toContain("h-12");
                expect(classes.some((name) => name.startsWith("min-h-"))).toBe(true);
            }
            // Stacked on a narrow screen, side by side from `sm`.
            expect(button("error-screen-recovery")?.className).toContain("w-full");
            expect(button("error-screen-recovery")?.parentElement?.className).toContain("flex-col");
        });

        it("announces itself once, with the status in words and an icon that is hidden from assistive technology", () => {
            open(generic());

            const alert = target.querySelector('[role="alert"]');
            expect(alert?.querySelector("h1")?.textContent?.trim()).toBe("We could not open this world.");
            expect(target.querySelector('[aria-hidden="true"] svg')).not.toBeNull();
        });
    });

    describe("text", () => {
        it("says, for an error raised in the browser, what happened and what to do, in our words", () => {
            open(generic());

            expect(target.querySelector("h1")?.textContent?.trim()).toBe("We could not open this world.");
            expect(target.querySelector('[data-testid="error-screen-body"]')?.textContent).toBe(
                "Reload the page to try again. If this keeps happening, contact your administrator.",
            );
        });

        it("says it was the network when the server could not be reached", () => {
            open({ ...generic(), clientErrorKind: "network" });

            expect(target.querySelector("h1")?.textContent?.trim()).toBe("We could not reach the server.");
            expect(target.querySelector('[data-testid="error-screen-body"]')?.textContent).toContain(
                "Check your internet connection",
            );
        });

        it("keeps the server's own title, subtitle and details, with no blank line added around the details", () => {
            open(serverError());

            expect(target.querySelector("h1")?.textContent?.trim()).toBe("This world is closed");
            expect(target.textContent).toContain("Opens at 9 am");
            // `whitespace-pre-line` shows every newline: the paragraph holds the details and nothing else.
            const body = target.querySelector('[data-testid="error-screen-body"]');
            expect(body?.className).toContain("whitespace-pre-line");
            expect(body?.textContent).toBe("Line one\nLine two");
        });

        it("shows a retry with its countdown and no title when the server sent none", () => {
            open(retry(3000));

            expect(target.querySelector("h1")).toBeNull();
            expect(target.querySelector('[data-testid="error-screen-body"]')?.textContent).toBe("Trying again in 3 s");
            // Each tick must not be read out again.
            expect(target.querySelector('[data-testid="error-screen-body"]')?.getAttribute("aria-live")).toBe("off");
        });

        it("labels the recovery of a retry with the server's own words, and keeps no button when a manual retry is not allowed", () => {
            open(retry(3000));
            expect(button("error-screen-recovery")?.textContent?.trim()).toBe("Retry");

            show({ ...retry(3000), canRetryManual: false });
            expect(button("error-screen-recovery")).toBeNull();
            expect(target.textContent).toContain("Trying again in 3 s");
        });

        it("still offers a way out for a type it does not know", () => {
            open(ErrorScreenMessage.fromPartial({ type: "redirect", code: "X", title: "Moved" }));

            expect(button("error-screen-recovery")?.textContent?.trim()).toBe("Reload the page");
        });
    });

    describe("reconnecting", () => {
        it("offers a quiet reload while it reconnects, and no log out", () => {
            open(reconnecting());

            const reloadButton = button("error-screen-reload");
            expect(reloadButton?.textContent?.trim()).toBe("Reload the page");
            expect(reloadButton?.className).not.toContain("bg-(--k-accent)");
            expect(button("error-screen-logout")).toBeNull();
            expect(target.querySelector('[data-testid="reconnecting-error-screen"]')).not.toBeNull();

            reloadButton?.click();
            expect(reload).toHaveBeenCalledTimes(1);
        });

        it("shows a live gentle spinner under reduced motion, and no picture, even when one is sent", () => {
            open(ErrorScreenMessage.fromPartial({ ...reconnecting(), image: "https://cdn.example.com/loading.gif" }));

            expect(target.querySelector("img")).toBeNull();
            const spinnerClass = target.querySelector("svg")?.getAttribute("class") ?? "";
            expect(spinnerClass).toContain("animate-[spin_2s_linear_infinite]");
            expect(spinnerClass).not.toContain("motion-reduce:animate-none");
        });
    });

    describe("picture", () => {
        it("keeps a picture that the server or the admin chose, in place of the icon", () => {
            open(
                ErrorScreenMessage.fromPartial({
                    type: "error",
                    code: "X",
                    title: "Closed",
                    image: "https://cdn.example.com/closed.png",
                }),
            );

            expect(target.querySelector("img")?.getAttribute("src")).toBe("https://cdn.example.com/closed.png");
            expect(target.querySelector("img")?.getAttribute("alt")).toBe("");
        });
    });

    describe("technical details", () => {
        const details = () => target.querySelector<HTMLDetailsElement>('details[data-testid="error-details"]');
        const clipboard = { writeText: vi.fn<(text: string) => Promise<void>>() };

        beforeEach(() => {
            clipboard.writeText.mockResolvedValue(undefined);
            Object.defineProperty(navigator, "clipboard", { value: clipboard, configurable: true });
            vi.spyOn(console, "error").mockImplementation(() => {});
        });

        afterEach(() => {
            Reflect.deleteProperty(navigator, "clipboard");
        });

        it("are collapsed, and holding them open copies nothing", () => {
            open(generic());

            expect(details()?.open).toBe(false);
            expect(details()?.querySelector("summary")?.textContent?.trim()).toBe("Show details");

            details()!.open = true;
            details()!.dispatchEvent(new Event("toggle"));
            flushSync();

            expect(details()?.querySelector("pre")?.textContent).toBe(
                "Error code INTERNAL_ERROR\nTypeError. x is not a function",
            );
            expect(clipboard.writeText).not.toHaveBeenCalled();
            expect(details()?.querySelector(".k-turn")?.classList.contains("is-open")).toBe(true);
        });

        it("are copied by the button, which says so, and say it when the copy fails", async () => {
            open(generic());
            const copy = () => button("error-details-copy");
            const status = () => target.querySelector('[data-testid="error-details-status"]');

            copy()?.click();
            await vi.advanceTimersByTimeAsync(0);
            flushSync();
            expect(clipboard.writeText).toHaveBeenCalledWith(
                "Error code INTERNAL_ERROR\nTypeError. x is not a function",
            );
            expect(status()?.textContent).toBe("Details copied");
            expect(status()?.getAttribute("role")).toBe("status");
            await vi.advanceTimersByTimeAsync(2000);
            flushSync();
            expect(status()?.textContent).toBe("");

            clipboard.writeText.mockRejectedValueOnce(new DOMException("denied", "NotAllowedError"));
            copy()?.click();
            await vi.advanceTimersByTimeAsync(0);
            flushSync();
            expect(status()?.textContent).toBe("Could not copy. Select the text and copy it yourself.");
            expect(console.error).toHaveBeenCalled();
        });

        it("say so when the browser has no clipboard at all", async () => {
            Reflect.deleteProperty(navigator, "clipboard");
            open(generic());

            button("error-details-copy")?.click();
            await vi.advanceTimersByTimeAsync(0);
            flushSync();

            expect(target.querySelector('[data-testid="error-details-status"]')?.textContent).toContain(
                "Could not copy",
            );
        });

        it("are left out of a screen that mends itself, and of one with nothing to tell", () => {
            open(retry(3000));
            expect(details()).toBeNull();

            show(reconnecting());
            expect(details()).toBeNull();

            show(ErrorScreenMessage.fromPartial({ type: "error", title: "Closed" }));
            expect(details()).toBeNull();

            show(serverError());
            expect(details()?.querySelector("pre")?.textContent).toBe("Error code WORLD_CLOSED");
        });
    });

    describe("focus", () => {
        it("lands on the screen, not on a button, so a stray key does not reload the page or sign anyone out", () => {
            const outside = document.createElement("button");
            document.body.appendChild(outside);
            outside.focus();

            open(unauthorized());

            expect(document.activeElement).toBe(target.querySelector("main"));
            expect(document.activeElement).not.toBe(button("error-screen-recovery"));
            outside.remove();
        });

        it("comes back to the screen when the button that had it goes with the error that replaced it", () => {
            open(reconnecting());
            button("error-screen-reload")?.focus();
            expect(document.activeElement).toBe(button("error-screen-reload"));

            show(unauthorized());

            expect(document.activeElement).toBe(target.querySelector("main"));
        });
    });
});
