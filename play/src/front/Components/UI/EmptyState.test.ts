// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { createRawSnippet, flushSync, mount, unmount } from "svelte";
import EmptyState from "./EmptyState.svelte";

describe("EmptyState", () => {
    const target = document.createElement("div");
    let mounted: ReturnType<typeof mount> | undefined;

    afterEach(async () => {
        const current = mounted;
        mounted = undefined;
        if (current) await unmount(current);
        target.replaceChildren();
    });

    it("renders title, description, decorative icon, and action with status role by default", () => {
        mounted = mount(EmptyState, {
            target,
            props: {
                title: "No tasks yet",
                description: "Create a list to organize your work.",
                dataTestId: "todo-empty",
                icon: createRawSnippet(() => ({ render: () => '<svg data-testid="empty-svg"></svg>' })),
                action: createRawSnippet(() => ({ render: () => '<button type="button">Add list</button>' })),
            },
        });
        flushSync();

        const root = target.querySelector<HTMLElement>('[data-testid="todo-empty"]');
        expect(root?.getAttribute("role")).toBe("status");
        expect(root?.classList.contains("k-empty")).toBe(true);
        expect(root?.querySelector(".k-empty-icon")?.getAttribute("aria-hidden")).toBe("true");
        expect(root?.querySelector(".k-empty-title")?.textContent).toBe("No tasks yet");
        expect(root?.querySelector(".k-empty-description")?.textContent).toBe("Create a list to organize your work.");
        expect(root?.querySelector("button")?.textContent).toBe("Add list");
    });

    it("supports alert role and compact sm size", () => {
        mounted = mount(EmptyState, {
            target,
            props: {
                role: "alert",
                size: "sm",
                title: "Load failed",
                dataTestId: "error-empty",
            },
        });
        flushSync();

        const root = target.querySelector<HTMLElement>('[data-testid="error-empty"]');
        expect(root?.getAttribute("role")).toBe("alert");
        expect(root?.getAttribute("data-size")).toBe("sm");
    });
});
