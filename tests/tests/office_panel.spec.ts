import { expect, test, type Locator } from "@playwright/test";
import { getPage } from "./utils/auth";

async function brightestCornerPixel(panel: Locator) {
    const page = panel.page();
    const bounds = await panel.boundingBox();
    if (!bounds) throw new Error("The office side panel has no visible bounds");
    const corner = await page.screenshot({
        clip: { x: Math.ceil(bounds.x), y: Math.ceil(bounds.y), width: 16, height: 16 },
        scale: "css",
    });
    return page.evaluate(async (encoded) => {
        const pixels = Uint8Array.from(atob(encoded), (byte) => byte.charCodeAt(0));
        const image = await createImageBitmap(new Blob([pixels], { type: "image/png" }));
        const context = new OffscreenCanvas(image.width, image.height).getContext("2d");
        if (!context) throw new Error("Could not sample the panel screenshot");
        context.drawImage(image, 0, 0);
        image.close();
        const { data } = context.getImageData(0, 0, 16, 16);
        return Math.max(...data.filter((_, offset) => offset % 4 !== 3));
    }, corner.toString("base64"));
}

test("the shared office panel masks the bright map at its upper-left corner", async ({ browser }) => {
    const officeUrl = process.env.KONCLUI_OFFICE_URL ?? "";
    test.skip(!officeUrl, "Requires a Koncluí office");
    await using page = await getPage(browser, "Alice", officeUrl, {
        contextOptions: { viewport: { width: 1095, height: 1149 }, reducedMotion: "reduce" },
    });
    await page.addStyleTag({ content: "#game canvas { filter: brightness(0) invert(1) !important; }" });
    const shell = page.getByTestId("konclui-shell");
    const panel = shell.locator("#konclui-side-panel");
    const people = shell.locator(".rail").getByRole("button", { name: /^(people|pessoas)/i });
    const chat = shell.locator(".rail").getByRole("button", { name: /^(chat|conversa|messages|mensagens)/i });
    await chat.click();
    await people.click();
    await expect(people).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => brightestCornerPixel(panel)).toBeLessThan(90);
    await chat.click();
    await expect(chat).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => brightestCornerPixel(panel)).toBeLessThan(90);
});
