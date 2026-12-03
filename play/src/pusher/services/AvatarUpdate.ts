import type { CharacterTextureMessage, WokaList } from "@workadventure/messages";
import { wokaPartNames } from "@workadventure/messages";

/** Resolve only IDs offered to this user by the same catalog as the avatar picker. */
export function resolveAvatarTextures(
    value: unknown,
    catalog: WokaList | undefined,
): CharacterTextureMessage[] | undefined {
    if (!catalog || !Array.isArray(value) || value.length < 1 || value.length > 7) return undefined;
    if (!value.every((id) => typeof id === "string" && id.length > 0 && id.length <= 256)) return undefined;
    if (new Set(value).size !== value.length) return undefined;
    const textures = new Map<string, string>();
    for (const part of wokaPartNames) {
        for (const collection of catalog[part]?.collections ?? []) {
            for (const texture of collection.textures) {
                if (!textures.has(texture.id)) textures.set(texture.id, texture.url);
            }
        }
    }
    const result: CharacterTextureMessage[] = [];
    for (const id of value as string[]) {
        const url = textures.get(id);
        if (url === undefined) return undefined;
        result.push({ id, url });
    }
    return result;
}
