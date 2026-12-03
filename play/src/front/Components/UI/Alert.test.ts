// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { createRawSnippet, flushSync, mount, unmount } from "svelte";
import Alert from "./Alert.svelte";

describe("Alert", () => {
    const target = document.createElement("div");
    let mounted: ReturnType<typeof mount> | undefined;

    afterEach(async () => {
        const current = mounted;
        mounted = undefined;
        if (current) await unmount(current);
        target.replaceChildren();
    });

    it("preserves simple children-only rendering across variants including info", () => {
        mounted = mount(Alert, {
            target,
            props: {
                variant: "info",
                dataTestId: "info-alert",
                role: "status",
                children: createRawSnippet(() => ({ render: () => "<span>Room synced</span>" })),
            },
        });
        flushSync();

        const root = target.querySelector<HTMLElement>('[data-testid="info-alert"]');
        expect(root?.getAttribute("role")).toBe("status");
        expect(root?.getAttribute("data-variant")).toBe("info");
        expect(root?.textContent?.trim()).toBe("Room synced");
    });

    it("renders optional title, leading icon, and trailing action snippets", () => {
        mounted = mount(Alert, {
            target,
            props: {
                variant: "danger",
                title: "Upload failed",
                icon: createRawSnippet(() => ({ render: () => '<svg data-testid="alert-icon"></svg>' })),
                action: createRawSnippet(() => ({ render: () => '<button type="button">Retry</button>' })),
                children: createRawSnippet(() => ({ render: () => "<span>File exceeds limit</span>" })),
            },
        });
        flushSync();

        expect(target.querySelector('[data-testid="alert-icon"]')).not.toBeNull();
        expect(target.textContent).toContain("Upload failed");
        expect(target.textContent).toContain("File exceeds limit");
        expect(target.querySelector("button")?.textContent).toBe("Retry");
    });
});
