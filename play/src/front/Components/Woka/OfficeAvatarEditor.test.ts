// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import { loadLocale } from "../../../i18n/i18n-util.sync";
import { setLocale } from "../../../i18n/i18n-svelte";
import OfficeAvatarEditor from "./OfficeAvatarEditor.svelte";

const { game } = vi.hoisted(() => ({ game: { loadWokaData: vi.fn(), saved: ["preset-1"] } }));
vi.mock("../../Phaser/Game/GameManager", () => ({
    gameManager: { loadWokaData: game.loadWokaData, getCharacterTextureIds: () => game.saved },
}));
vi.mock("../../Enum/ComputedConst", () => ({ ABSOLUTE_PUSHER_URL: "https://play.example/" }));
const layer = (ids: string[]) => ({
    collections: [
        { name: "Choices", position: 0, textures: ids.map((id) => ({ id, name: id, url: `${id}.png`, position: 0 })) },
    ],
});
const catalog = {
    woka: layer(["preset-1", "preset-2"]),
    body: layer(["body-1", "body-2"]),
    eyes: layer([]),
    hair: layer([]),
    clothes: layer([]),
    hat: layer([]),
    accessory: layer([]),
};

describe("office avatar editor", () => {
    let target: HTMLDivElement;
    let component: ReturnType<typeof mount>;
    const settle = async () => {
        await new Promise<void>((resolve) => {
            setTimeout(resolve, 0);
        });
        flushSync();
    };
    beforeEach(() => {
        loadLocale("en-US");
        setLocale("en-US");
        vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
        game.loadWokaData.mockResolvedValue(catalog);
        target = document.createElement("div");
        document.body.append(target);
    });
    afterEach(async () => {
        if (component) await unmount(component);
        target.remove();
        vi.restoreAllMocks();
    });
    it("keeps choices in a draft until save and cancels without applying", async () => {
        const close = vi.fn();
        const apply = vi.fn().mockResolvedValue(undefined);
        component = mount(OfficeAvatarEditor, { target, props: { close, apply } });
        await settle();
        expect(target.querySelector('[data-texture-id="preset-1"]')?.getAttribute("aria-pressed")).toBe("true");
        target.querySelector<HTMLButtonElement>('[data-texture-id="preset-2"]')?.click();
        flushSync();
        expect(apply).not.toHaveBeenCalled();
        [...target.querySelectorAll("button")].find((button) => button.textContent?.trim() === "Cancel")?.click();
        expect(close).toHaveBeenCalledOnce();
        expect(apply).not.toHaveBeenCalled();
    });
    it("applies the selected parts and closes after success", async () => {
        const close = vi.fn();
        const apply = vi.fn().mockResolvedValue(undefined);
        component = mount(OfficeAvatarEditor, { target, props: { close, apply } });
        await settle();
        [...target.querySelectorAll("button")]
            .find((button) => button.textContent?.trim() === "Build your WOKA")
            ?.click();
        flushSync();
        target.querySelector<HTMLButtonElement>('[data-texture-id="body-2"]')?.click();
        flushSync();
        target.querySelector<HTMLButtonElement>('[data-testid="avatar-save"]')?.click();
        await settle();
        expect(apply).toHaveBeenCalledWith(["body-2"], catalog);
        expect(close).toHaveBeenCalledOnce();
    });
    it("marks the selected mode and allows an optional part to be cleared", async () => {
        const data = { ...catalog, hat: layer(["hat-1"]) };
        game.loadWokaData.mockResolvedValue(data);
        component = mount(OfficeAvatarEditor, { target, props: { close: vi.fn(), apply: vi.fn() } });
        await settle();
        target.querySelector<HTMLButtonElement>('[data-testid="avatar-parts"]')?.click();
        flushSync();
        const selected = target.querySelector<HTMLButtonElement>('[data-testid="avatar-parts"]');
        expect(selected?.getAttribute("aria-pressed")).toBe("true");
        expect(selected?.className).toContain("bg-(--k-hover)");
        [...target.querySelectorAll("button")].find((button) => button.textContent?.trim() === "Hat")?.click();
        flushSync();
        expect(target.querySelector('[data-texture-id="hat-1"]')?.getAttribute("aria-pressed")).toBe("true");
        [...target.querySelectorAll("button")].find((button) => button.textContent?.trim() === "None")?.click();
        flushSync();
        expect(target.querySelector('[data-texture-id="hat-1"]')?.getAttribute("aria-pressed")).toBe("false");
    });
    it("randomizes the active preset without applying it", async () => {
        vi.spyOn(Math, "random").mockReturnValue(0.99);
        const apply = vi.fn();
        component = mount(OfficeAvatarEditor, { target, props: { close: vi.fn(), apply } });
        await settle();
        [...target.querySelectorAll("button")].find((button) => button.textContent?.trim() === "Randomize")?.click();
        flushSync();
        expect(target.querySelector('[data-texture-id="preset-2"]')?.getAttribute("aria-pressed")).toBe("true");
        expect(apply).not.toHaveBeenCalled();
    });
    it("holds the displayed draft while a save is pending", async () => {
        let finish: () => void = () => undefined;
        const apply = vi.fn(
            () =>
                new Promise<void>((resolve) => {
                    finish = resolve;
                }),
        );
        const close = vi.fn();
        component = mount(OfficeAvatarEditor, { target, props: { close, apply } });
        await settle();
        target.querySelector<HTMLButtonElement>('[data-testid="avatar-save"]')?.click();
        flushSync();
        expect(apply).toHaveBeenCalledOnce();
        const editorContent =
            target.querySelector<HTMLElement>('[data-testid="avatar-parts"]')?.parentElement?.parentElement
                ?.parentElement;
        expect(editorContent?.inert).toBe(true);
        [...target.querySelectorAll("button")].find((button) => button.textContent?.trim() === "Cancel")?.click();
        expect(close).not.toHaveBeenCalled();
        finish();
        await settle();
        expect(close).toHaveBeenCalledOnce();
    });
});
