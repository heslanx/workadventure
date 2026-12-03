// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRawSnippet, flushSync, mount, unmount } from "svelte";
import { loadLocale } from "../../../i18n/i18n-util.sync";
import { setLocale } from "../../../i18n/i18n-svelte";
import Dialog from "./Dialog.svelte";

describe("Dialog", () => {
    const target = document.createElement("div");
    let mounted: ReturnType<typeof mount> | undefined;

    beforeEach(() => {
        loadLocale("en-US");
        setLocale("en-US");
        document.body.appendChild(target);
    });

    afterEach(async () => {
        const current = mounted;
        mounted = undefined;
        if (current) await unmount(current);
        target.remove();
    });

    it("renders role=dialog, aria-modal, traps focus, closes on Escape/scrim, and restores focus to opener", async () => {
        const opener = document.createElement("button");
        opener.textContent = "Open";
        document.body.appendChild(opener);
        opener.focus();

        const onclose = vi.fn();
        mounted = mount(Dialog, {
            target,
            props: {
                open: true,
                title: "Confirm action",
                onclose,
                dataTestId: "confirm-dialog",
                children: createRawSnippet(() => ({
                    render: () => '<button type="button" data-testid="inside-btn">OK</button>',
                })),
            },
        });
        flushSync();

        const dialog = target.querySelector<HTMLElement>('[data-testid="confirm-dialog"]');
        expect(dialog?.getAttribute("role")).toBe("dialog");
        expect(dialog?.getAttribute("aria-modal")).toBe("true");
        expect(dialog?.classList.contains("k-chrome")).toBe(true);
        expect(target.querySelector(".k-scrim")).not.toBeNull();
        expect(dialog?.contains(document.activeElement)).toBe(true);

        dialog?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        expect(onclose).toHaveBeenCalledTimes(1);

        const scrim = target.querySelector<HTMLElement>(".k-scrim");
        scrim?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
        expect(onclose).toHaveBeenCalledTimes(2);

        const current = mounted;
        mounted = undefined;
        if (current) await unmount(current);
        expect(document.activeElement).toBe(opener);
        opener.remove();
    });
});
