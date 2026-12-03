// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import { warningMessageStore } from "../../Stores/ErrorStore";
import WarningToast from "./WarningToast.svelte";

vi.mock("../../../i18n/i18n-svelte", async () => {
    const { readable } = await import("svelte/store");
    const path = (keys: string[]): unknown =>
        new Proxy((values?: unknown) => keys.join(".") + (values === undefined ? "" : JSON.stringify(values)), {
            get: (_target, key) => (typeof key === "string" ? path([...keys, key]) : undefined),
        });
    const LL = readable(path([]));
    return { LL, default: LL, locale: readable("en-US") };
});

describe("WarningToast", () => {
    const target = document.createElement("div");
    let component: ReturnType<typeof mount> | undefined;

    beforeEach(() => {
        vi.useFakeTimers();
        document.body.append(target);
    });

    afterEach(async () => {
        const mounted = component;
        component = undefined;
        if (mounted) await unmount(mounted);
        target.replaceChildren();
        warningMessageStore.removeWarningMessage("w1");
        warningMessageStore.removeWarningMessage("w2");
        vi.useRealTimers();
    });

    function show(): HTMLElement {
        warningMessageStore.addWarningMessage("The map could not be saved. Try again.", { id: "w1", closable: true });
        component = mount(WarningToast, { target });
        flushSync();
        return target.querySelector('[data-testid="warning-toast"]') as HTMLElement;
    }

    it("wraps the message in no emoji: it is read once, as written", () => {
        const toast = show();

        const message = toast.querySelector('[data-testid="warning-toast-message"]');
        expect(message?.textContent?.trim()).toBe("The map could not be saved. Try again.");
        expect(toast.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
    });

    it("keeps one leading icon, hidden from assistive technology", () => {
        const toast = show();

        const icons = toast.querySelectorAll('[data-testid="warning-toast-icon"]');
        expect(icons).toHaveLength(1);
        expect(icons[0].getAttribute("aria-hidden")).toBe("true");
    });

    it("announces the message and only the message as an alert", () => {
        const toast = show();

        const alerts = toast.querySelectorAll('[role="alert"]');
        expect(alerts).toHaveLength(1);
        expect(alerts[0].getAttribute("data-testid")).toBe("warning-toast-message");
    });

    it("takes the shell's chrome and surface motion instead of its own translucent blurred panel", () => {
        const toast = show();

        expect(toast.classList.contains("k-chrome")).toBe(true);
        expect(toast.style.getPropertyValue("--k-enter-y")).toBe("-16px");
    });

    it("has a close button with an accessible name that removes the message", () => {
        const toast = show();
        const close = toast.querySelector<HTMLButtonElement>('[data-testid="warning-toast-close"]');

        expect(close?.getAttribute("aria-label")).toBe("notification.closeToast");
        close?.click();
        flushSync();

        expect(toast.querySelector('[data-testid="warning-toast-message"]')).toBeNull();
    });
});
