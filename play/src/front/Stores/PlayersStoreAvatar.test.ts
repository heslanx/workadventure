import { describe, expect, it } from "vitest";
import { Subject } from "rxjs";
import { AvailabilityStatus, PositionMessage_Direction } from "@workadventure/messages";
import type { PlayerDetailsUpdatedMessage } from "@workadventure/messages";
import type { MessageUserJoined } from "../Connection/ConnexionModels";
import type { RoomConnection } from "../Connection/RoomConnection";
import { playersStore } from "./PlayersStore";

describe("players store avatar snapshots", () => {
    it("updates textures without reverting a player's live status", () => {
        const joins = new Subject<MessageUserJoined>();
        const details = new Subject<PlayerDetailsUpdatedMessage>();
        const leaves = new Subject<{ userId: number }>();
        playersStore.connectToRoomConnection({
            userJoinedMessageStream: joins,
            playerDetailsUpdatedMessageStream: details,
            userLeftMessageStream: leaves,
        } as unknown as RoomConnection);
        const join: MessageUserJoined = {
            userId: 1,
            userUuid: "user",
            name: "Player",
            position: { x: 0, y: 0, moving: false, direction: PositionMessage_Direction.DOWN },
            characterTextures: [{ id: "old", url: "old.png" }],
            availabilityStatus: AvailabilityStatus.ONLINE,
            visitCardUrl: null,
            companionTexture: undefined,
            outlineColor: undefined,
            variables: new Map(),
        };
        joins.next(join);
        details.next({
            userId: 1,
            details: { availabilityStatus: AvailabilityStatus.BUSY },
        } as PlayerDetailsUpdatedMessage);
        joins.next({ ...join, characterTextures: [{ id: "new", url: "new.png" }] });
        expect(playersStore.getPlayerById(1)).toMatchObject({
            availabilityStatus: AvailabilityStatus.BUSY,
            characterTextures: [{ id: "new", url: "new.png" }],
        });
        joins.complete();
        details.complete();
        leaves.complete();
    });
});
