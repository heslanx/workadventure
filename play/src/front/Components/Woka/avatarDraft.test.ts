import { describe, expect, it } from "vitest";
import { avatarDraft, avatarIds, initialParts, resolveAvatarTextures } from "./avatarDraft";
import type { WokaData } from "./WokaTypes";

const layer = (...ids: string[]) => ({
    collections: [{ name: "one", position: 0, textures: ids.map((id) => ({ id, name: id, url: id, position: 0 })) }],
});
const catalog: WokaData = {
    woka: layer("preset"),
    body: layer("body"),
    eyes: layer("eyes"),
    hair: layer("hair"),
    clothes: layer("clothes"),
    hat: layer("hat"),
    accessory: layer("accessory"),
};

describe("office avatar draft", () => {
    it("keeps the selected preset", () => {
        expect(avatarIds(avatarDraft(catalog, ["preset"]))).toEqual(["preset"]);
    });
    it("matches sparse parts by category rather than position", () => {
        const draft = avatarDraft(catalog, ["body", "hair", "hat"]);
        expect(draft).toEqual({ body: "body", hair: "hair", hat: "hat" });
        expect(avatarIds(draft)).toEqual(["body", "hair", "hat"]);
    });
    it("builds an editable initial parts draft from a preset", () => {
        expect(avatarIds(initialParts(catalog))).toEqual(["body", "eyes", "hair", "clothes", "hat", "accessory"]);
    });
    it("resolves peer IDs against the room catalog, ignoring supplied URLs", () => {
        expect(
            resolveAvatarTextures(
                catalog,
                [{ id: "body", url: "https://attacker.invalid/track" }],
                "https://office.example/",
            ),
        ).toEqual([{ id: "body", url: "https://office.example/body" }]);
        expect(() =>
            resolveAvatarTextures(
                catalog,
                [{ id: "unknown", url: "https://attacker.invalid/track" }],
                "https://office.example/",
            ),
        ).toThrow();
    });
});
