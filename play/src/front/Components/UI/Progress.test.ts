// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import Progress from "./Progress.svelte";

describe("Progress", () => {
    const target = document.createElement("div");
    let mounted: ReturnType<typeof mount> | undefined;

    afterEach(async () => {
        const current = mounted;
        mounted = undefined;
        if (current) await unmount(current);
        target.replaceChildren();
    });

    it("drives determinate fill via --k-progress scaleX without inline width animation", () => {
        mounted = mount(Progress, {
            target,
            props: {
                value: 45,
                max: 100,
                label: "Uploading file",
                showValue: true,
                dataTestId: "upload-progress",
            },
        });
        flushSync();

        const bar = target.querySelector<HTMLElement>('[role="progressbar"]');
        const fill = target.querySelector<HTMLElement>(".k-progress-fill");
        expect(bar?.getAttribute("aria-valuenow")).toBe("45");
        expect(bar?.getAttribute("aria-valuemax")).toBe("100");
        expect(fill?.getAttribute("data-state")).toBe("determinate");
        expect(fill?.style.getPropertyValue("--k-progress")).toBe("0.45");
        expect(fill?.style.width).toBe("");
        expect(target.textContent).toContain("45%");
    });

    it("supports indeterminate mode with omitted aria-valuenow", () => {
        mounted = mount(Progress, {
            target,
            props: {
                label: "Preparing world",
            },
        });
        flushSync();

        const bar = target.querySelector<HTMLElement>('[role="progressbar"]');
        const fill = target.querySelector<HTMLElement>(".k-progress-fill");
        expect(bar?.hasAttribute("aria-valuenow")).toBe(false);
        expect(fill?.getAttribute("data-state")).toBe("indeterminate");
    });
});
