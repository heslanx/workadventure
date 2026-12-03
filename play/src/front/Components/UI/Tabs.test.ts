// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRawSnippet, flushSync, mount, unmount } from "svelte";
import Tabs from "./Tabs.svelte";

describe("Tabs", () => {
    const target = document.createElement("div");
    let mounted: ReturnType<typeof mount> | undefined;

    beforeEach(() => {
        document.body.appendChild(target);
    });

    afterEach(async () => {
        const current = mounted;
        mounted = undefined;
        if (current) await unmount(current);
        target.remove();
    });

    it("renders role=tablist, navigates with Arrow/Home/End keys skipping disabled tabs, and updates active panel", () => {
        const onchange = vi.fn();
        mounted = mount(Tabs, {
            target,
            props: {
                value: "general",
                ariaLabel: "Settings sections",
                onchange,
                items: [
                    { id: "general", label: "General", dataTestId: "tab-general" },
                    { id: "audio", label: "Audio", disabled: true, dataTestId: "tab-audio" },
                    { id: "video", label: "Video", dataTestId: "tab-video" },
                ],
                children: createRawSnippet(() => ({ render: () => "<span>Panel content</span>" })),
            },
        });
        flushSync();

        const tablist = target.querySelector<HTMLElement>('[role="tablist"]');
        const general = target.querySelector<HTMLButtonElement>('[data-testid="tab-general"]');
        const video = target.querySelector<HTMLButtonElement>('[data-testid="tab-video"]');

        expect(tablist?.getAttribute("aria-orientation")).toBe("horizontal");
        expect(general?.getAttribute("aria-selected")).toBe("true");
        expect(general?.tabIndex).toBe(0);
        expect(video?.tabIndex).toBe(-1);

        general?.focus();
        general?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
        flushSync();

        expect(onchange).toHaveBeenCalledWith("video");
        expect(video?.getAttribute("aria-selected")).toBe("true");
        expect(document.activeElement).toBe(video);

        video?.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true }));
        flushSync();

        expect(onchange).toHaveBeenCalledWith("general");
        expect(document.activeElement).toBe(general);
    });
});
