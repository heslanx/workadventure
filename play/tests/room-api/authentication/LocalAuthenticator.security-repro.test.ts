import { describe, expect, it, vi } from "vitest";
import authenticator from "../../../src/room-api/authentication/LocalAuthenticator";

// Security repro (local only): a valid API key must not allow rooms outside FRONT_URL.
vi.mock("../../../src/pusher/enums/EnvironmentVariable", () => ({
    FRONT_URL: "https://play.example.com",
    ROOM_API_SECRET_KEY: "throwaway-room-api-key",
}));

const validKey = "throwaway-room-api-key";

describe("LocalAuthenticator FRONT_URL check (security repro)", () => {
    it("accepts a room that really lives under FRONT_URL (sanity)", async () => {
        await expect(
            authenticator(validKey, "https://play.example.com/_/global/maps.example.com/map.json"),
        ).resolves.toBeUndefined();
    });

    it.each([
        "https://play.example.com.evil.example/x",
        "https://play.example.comevil.example/x",
        "https://play.example.com@evil.example/x",
    ])("rejects %s with a valid key", async (room) => {
        const outcome = await authenticator(validKey, room).then(
            () => "ACCEPTED",
            (e: unknown) => `REJECTED(${(e as { details?: string }).details})`,
        );
        console.log(`[repro:C01-2] room=${room} -> ${outcome}`);
        expect(outcome).toMatch(/^REJECTED/);
    });
});
