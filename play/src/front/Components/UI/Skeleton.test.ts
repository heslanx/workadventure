// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import Skeleton from "./Skeleton.svelte";

describe("Skeleton", () => {
    const target = document.createElement("div");
    let mounted: ReturnType<typeof mount> | undefined;

    afterEach(async () => {
        const current = mounted;
        mounted = undefined;
        if (current) await unmount(current);
        target.replaceChildren();
    });

    it("renders decorative skeleton bar with variant and dimensions", () => {
        mounted = mount(Skeleton, {
            target,
            props: {
                variant: "circle",
                width: "40px",
                height: "40px",
                dataTestId: "avatar-skeleton",
            },
        });
        flushSync();

        const node = target.querySelector<HTMLElement>('[data-testid="avatar-skeleton"]');
        expect(node?.classList.contains("k-skeleton")).toBe(true);
        expect(node?.getAttribute("data-variant")).toBe("circle");
        expect(node?.getAttribute("aria-hidden")).toBe("true");
        expect(node?.style.width).toBe("40px");
        expect(node?.style.height).toBe("40px");
    });

    it("renders multi-line text skeleton with optional accessible status label", () => {
        mounted = mount(Skeleton, {
            target,
            props: {
                variant: "text",
                lines: 3,
                label: "Loading rooms",
                dataTestId: "rooms-skeleton",
            },
        });
        flushSync();

        const root = target.querySelector<HTMLElement>('[data-testid="rooms-skeleton"]');
        expect(root?.getAttribute("role")).toBe("status");
        expect(root?.textContent).toContain("Loading rooms");
        expect(root?.querySelectorAll(".k-skeleton")).toHaveLength(3);
    });
});
