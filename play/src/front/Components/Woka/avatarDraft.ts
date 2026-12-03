import type { WokaBodyPart, WokaData } from "./WokaTypes";

export const avatarParts: WokaBodyPart[] = ["body", "eyes", "hair", "clothes", "hat", "accessory"];

/** Match saved IDs by category, since optional parts need not occupy a fixed array position. */
export function avatarDraft(data: WokaData, ids: string[]): Record<string, string> {
    const preset = data.woka?.collections
        .flatMap((collection) => collection.textures)
        .find((texture) => ids.includes(texture.id));
    if (preset) return { woka: preset.id };
    const draft: Record<string, string> = {};
    for (const part of avatarParts) {
        const textures = data[part]?.collections.flatMap((collection) => collection.textures) ?? [];
        const selected = textures.find((texture) => ids.includes(texture.id));
        if (selected) draft[part] = selected.id;
    }
    return draft;
}

export function initialParts(data: WokaData): Record<string, string> {
    const draft: Record<string, string> = {};
    for (const part of avatarParts) {
        const first = data[part]?.collections.flatMap((collection) => collection.textures)[0];
        if (first) draft[part] = first.id;
    }
    return draft;
}

export function avatarIds(draft: Record<string, string>): string[] {
    return draft.woka ? [draft.woka] : avatarParts.map((part) => draft[part]).filter(Boolean);
}

/** Resolve peer-provided IDs only against this room's catalog. Never load peer-provided URLs. */
export function resolveAvatarTextures(data: WokaData, value: unknown, baseUrl: string): { id: string; url: string }[] {
    if (!Array.isArray(value) || value.length === 0 || value.length > avatarParts.length)
        throw new Error("Invalid avatar selection");
    const ids: unknown[] = value.map((item: unknown) =>
        typeof item === "string" ? item : item && typeof item === "object" && "id" in item ? item.id : undefined,
    );
    if (!ids.every((id) => typeof id === "string") || new Set(ids).size !== ids.length)
        throw new Error("Invalid avatar IDs");
    const textures = [...avatarParts, "woka"].flatMap(
        (part) => data[part]?.collections.flatMap((collection) => collection.textures) ?? [],
    );
    return ids.map((id) => {
        const texture = textures.find((candidate) => candidate.id === id);
        if (!texture) throw new Error(`Unknown avatar texture: ${String(id)}`);
        return { id: texture.id, url: new URL(texture.url, baseUrl).toString() };
    });
}
