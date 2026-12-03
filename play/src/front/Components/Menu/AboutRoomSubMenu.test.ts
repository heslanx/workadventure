// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import AboutRoomSubMenu from "./AboutRoomSubMenu.svelte";

vi.mock("../../../i18n/i18n-svelte", async () => {
    const { readable } = await import("svelte/store");
    const path = (keys: string[]): unknown =>
        new Proxy(() => keys.join("."), {
            get: (_target, key) => (typeof key === "string" ? path([...keys, key]) : undefined),
        });
    return { LL: readable(path([])) };
});
vi.mock("../../Phaser/Game/GameManager", () => ({
    gameManager: {
        getCurrentGameScene: () => ({
            mapFile: {
                properties: [
                    { name: "mapName", value: "Office" },
                    { name: "mapLink", value: "https://example.com/map" },
                    { name: "mapDescription", value: "Map description" },
                    { name: "mapCopyright", value: "Map author" },
                ],
                tilesets: [
                    { properties: [{ name: "tilesetCopyright", value: "Tiles author" }] },
                    { properties: [{ name: "tilesetCopyright", value: "Tiles author" }] },
                ],
                layers: [{ type: "tilelayer", properties: [{ name: "audioCopyright", value: "Audio author" }] }],
            },
        }),
    },
}));

describe("native map credits", () => {
    const target = document.createElement("div");
    let component: ReturnType<typeof mount> | undefined;

    afterEach(async () => {
        if (component) await unmount(component);
        target.replaceChildren();
    });

    it("shows the map metadata and each distinct attribution in accessible disclosures", () => {
        component = mount(AboutRoomSubMenu, { target, props: { native: true } });
        flushSync();
        expect(target.textContent).toContain("Office");
        expect(target.textContent).toContain("Map description");
        expect(target.querySelector("a")?.href).toBe("https://example.com/map");
        const sections = [...target.querySelectorAll("details")];
        expect(sections).toHaveLength(3);
        expect(sections[0].textContent).toContain("Map author");
        expect(sections[1].querySelectorAll("p")).toHaveLength(1);
        expect(sections[1].textContent).toContain("Tiles author");
        expect(sections[2].textContent).toContain("Audio author");
    });
});
