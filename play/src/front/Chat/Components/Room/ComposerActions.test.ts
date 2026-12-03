// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, tick, unmount } from "svelte";
import ComposerActions from "./ComposerActions.svelte";

let target: HTMLDivElement;
let component: ReturnType<typeof mount> | undefined;
let runFile: ReturnType<typeof vi.fn<() => void>>;
let runApp: ReturnType<typeof vi.fn<() => void>>;

async function show(
    actions = [
        { id: "fileAttachmentButton", label: "Attach file", icon: "file" as const, run: runFile },
        { id: "youtubeApplicationButton", label: "YouTube", image: "/youtube.svg", run: runApp },
    ],
) {
    component = mount(ComposerActions, { target, props: { actions, label: "Applications and attachments" } });
    flushSync();
    await tick();
}

const trigger = () => target.querySelector<HTMLButtonElement>('[data-testid="addApplicationButton"]');
const item = (id: string) => target.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);

beforeEach(() => {
    target = document.createElement("div");
    document.body.append(target);
    runFile = vi.fn<() => void>();
    runApp = vi.fn<() => void>();
});
afterEach(async () => {
    const mounted = component;
    component = undefined;
    if (mounted) await unmount(mounted);
    target.remove();
});

describe("composer actions", () => {
    it("hides the trigger if there is nothing to do", async () => {
        await show([]);
        expect(trigger()).toBeNull();
    });

    it("names the trigger, opens available actions, and supports keyboard navigation and Escape", async () => {
        await show();
        expect(trigger()?.title).toBe("Applications and attachments");
        expect(trigger()?.getAttribute("aria-haspopup")).toBe("menu");
        trigger()?.click();
        await tick();
        expect(trigger()?.getAttribute("aria-expanded")).toBe("true");
        await vi.waitFor(() => expect(document.activeElement).toBe(item("fileAttachmentButton")));
        item("fileAttachmentButton")?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
        expect(document.activeElement).toBe(item("youtubeApplicationButton"));
        item("youtubeApplicationButton")?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        flushSync();
        expect(target.querySelector('[role="menu"]')).toBeNull();
        expect(document.activeElement).toBe(trigger());
    });

    it("runs the selected action once, closes, and restores focus", async () => {
        await show();
        trigger()?.click();
        await tick();
        item("youtubeApplicationButton")?.click();
        flushSync();
        expect(runApp).toHaveBeenCalledOnce();
        expect(runFile).not.toHaveBeenCalled();
        expect(target.querySelector('[role="menu"]')).toBeNull();
        expect(document.activeElement).toBe(trigger());
    });

    it("dismisses when focus moves elsewhere", async () => {
        await show();
        const outside = document.createElement("button");
        function stopFocusIn(event: FocusEvent) {
            event.stopImmediatePropagation();
        }
        outside.addEventListener("focusin", stopFocusIn);
        document.body.append(outside);
        trigger()?.click();
        await tick();
        await vi.waitFor(() => expect(document.activeElement).toBe(item("fileAttachmentButton")));
        outside.focus();
        flushSync();
        expect(target.querySelector('[role="menu"]')).toBeNull();
        expect(document.activeElement).toBe(outside);
        outside.removeEventListener("focusin", stopFocusIn);
        outside.remove();
    });
});
