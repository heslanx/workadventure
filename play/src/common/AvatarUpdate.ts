/** Reserved player-variable names used for an in-place, catalog-validated avatar change. */
export const AVATAR_UPDATE_VARIABLE = "konclui.avatar";
export const AVATAR_UPDATE_ACK_VARIABLE = "konclui.avatar.ack";

export interface AvatarTexture {
    id: string;
    url: string;
}

export function parseAvatarTextures(value: unknown): AvatarTexture[] | undefined {
    if (!Array.isArray(value) || value.length < 1 || value.length > 7) return undefined;
    if (!value.every((item) => item && typeof item.id === "string" && typeof item.url === "string")) return undefined;
    return value.map(({ id, url }) => ({ id, url }));
}
