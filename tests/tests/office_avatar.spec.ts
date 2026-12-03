import { expect, test, type Page } from "@playwright/test";
import { getPage } from "./utils/auth";
import Map from "./utils/map";
import { evaluateScript } from "./utils/scripting";

function renderedLayers(page: Page, userId?: number) {
    return page.evaluate((id) => {
        const { e2eHooks } = window as unknown as {
            e2eHooks: { getRenderedAvatarTextureIds(userId?: number): string[] };
        };
        return e2eHooks.getRenderedAvatarTextureIds(id);
    }, userId);
}

function roomSessionId(page: Page) {
    return evaluateScript(page, () => {
        const { WA } = window as unknown as { WA: { player: { playerId: number } } };
        return WA.player.playerId;
    });
}

async function openEditor(page: Page) {
    await page.getByTestId("konclui-shell").locator("button.logo:visible").click();
    await page.getByTestId("office-menu-avatar").click();
    const editor = page.getByTestId("avatar-editor");
    await expect(editor).toBeVisible();
    await editor.getByTestId("avatar-presets").click();
    return editor;
}

test("editing an office avatar preserves the session and updates current and new observers", async ({ browser }) => {
    const officeUrl = process.env.KONCLUI_OFFICE_URL ?? "";
    test.skip(!officeUrl, "Requires a Koncluí office with the matching pusher and back");
    await using alice = await getPage(browser, "Alice", officeUrl);
    await using bob = await getPage(browser, "Bob", officeUrl);
    const position = await Map.getPosition(alice);
    await Map.teleportToPosition(bob, position.x, position.y);
    const id = await roomSessionId(alice);
    await expect.poll(() => renderedLayers(alice)).not.toEqual([]);
    const initial = await renderedLayers(alice);
    await expect.poll(() => renderedLayers(bob, id)).toEqual(initial);

    const editor = await openEditor(alice);
    const differentPreset = editor.locator('[data-testid="avatar-texture"][aria-pressed="false"]').first();
    await differentPreset.click();
    await alice.keyboard.press("Escape");
    await expect(editor).toBeHidden();
    expect(await renderedLayers(alice)).toEqual(initial);
    expect(await renderedLayers(bob, id)).toEqual(initial);

    await openEditor(alice);
    const selectedId = await differentPreset.getAttribute("data-texture-id");
    await differentPreset.click();
    await editor.getByTestId("avatar-save").click();
    await expect(editor).toBeHidden();
    await expect.poll(() => renderedLayers(alice)).toEqual([selectedId]);
    await expect.poll(() => renderedLayers(bob, id)).toEqual([selectedId]);
    expect(await Map.getPosition(alice)).toEqual(position);
    expect(await roomSessionId(alice)).toBe(id);

    await using charlie = await getPage(browser, "Charlie", officeUrl);
    await Map.teleportToPosition(charlie, position.x, position.y);
    await expect.poll(() => renderedLayers(charlie, id)).toEqual([selectedId]);
});
