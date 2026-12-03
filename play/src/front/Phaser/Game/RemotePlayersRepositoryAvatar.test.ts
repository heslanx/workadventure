import { describe, expect, it, vi } from "vitest";
import { AvailabilityStatus, PositionMessage_Direction } from "@workadventure/messages";
import type { MessageUserJoined } from "../../Connection/ConnexionModels";
import { RemotePlayersRepository } from "./RemotePlayersRepository";

vi.mock("../../Api/IframeListener", () => ({ iframeListener: {} }));
vi.mock("../../Connection/RoomConnection", () => ({ RoomConnection: {} }));

const player = (id: string): MessageUserJoined => ({
    userId: 1,
    userUuid: "user",
    name: "Player",
    characterTextures: [{ id, url: `${id}.png` }],
    position: { x: 0, y: 0, direction: PositionMessage_Direction.DOWN, moving: false },
    availabilityStatus: AvailabilityStatus.ONLINE,
    visitCardUrl: null,
    companionTexture: undefined,
    outlineColor: undefined,
    variables: new Map(),
});

describe("remote avatar snapshots", () => {
    it("updates the existing player without adding or removing them", () => {
        const repository = new RemotePlayersRepository();
        repository.addPlayer(player("old"));
        repository.reset();
        repository.addPlayer(player("new"));
        expect([...repository.getAddedPlayers()]).toEqual([]);
        expect([...repository.getRemovedPlayers()]).toEqual([]);
        const [update] = repository.getUpdatedPlayers();
        expect(update.updated.characterTextures).toBe(true);
        expect(update.player.characterTextures).toEqual([{ id: "new", url: "new.png" }]);
        expect(repository.getPlayers().size).toBe(1);
    });
    it("uses the latest textures when an update precedes the first render", () => {
        const repository = new RemotePlayersRepository();
        repository.addPlayer(player("old"));
        repository.addPlayer(player("new"));
        expect([...repository.getAddedPlayers()][0].characterTextures[0].id).toBe("new");
        expect([...repository.getUpdatedPlayers()]).toEqual([]);
    });
});
