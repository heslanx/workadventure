// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import FileTypeIcon from "./FileTypeIcon.svelte";

describe("FileTypeIcon", () => {
    const target = document.createElement("div");
    let mounted: ReturnType<typeof mount> | undefined;

    afterEach(async () => {
        const current = mounted;
        mounted = undefined;
        if (current) await unmount(current);
        target.replaceChildren();
    });

    it("renders decorative document SVG badge matching file extension", () => {
        mounted = mount(FileTypeIcon, { target, props: { fileName: "architecture-spec.pdf" } });
        flushSync();

        const root = target.querySelector<HTMLElement>('[data-testid="file-type-icon"]');
        expect(root?.getAttribute("aria-hidden")).toBe("true");
        expect(root?.dataset.fileCategory).toBe("pdf");
        expect(root?.textContent?.trim()).toBe("PDF");
    });
});
