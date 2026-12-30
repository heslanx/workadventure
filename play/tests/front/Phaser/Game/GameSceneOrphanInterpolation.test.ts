// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PositionMessage } from "@workadventure/messages";
import { PositionMessage_Direction } from "@workadventure/messages";
import { GameScene } from "../../../../src/front/Phaser/Game/GameScene";
import type { HasPlayerMovedInterface } from "../../../../src/front/Api/Events/HasPlayerMovedInterface";
import type { Room } from "../../../../src/front/Connection/Room";
import type { RemotePlayersRepository } from "../../../../src/front/Phaser/Game/RemotePlayersRepository";
import { biggestAvailableAreaStore } from "../../../../src/front/Stores/BiggestAvailableAreaStore";

type UserJoined = Parameters<RemotePlayersRepository["addPlayer"]>[0];
type UserMoved = Parameters<RemotePlayersRepository["movePlayer"]>[0];

interface FakeRemotePlayer {
    userId: number;
    x: number;
    y: number;
    companion: undefined;
    positions: HasPlayerMovedInterface[];
    updatePosition(position: HasPlayerMovedInterface): void;
    destroy: ReturnType<typeof vi.fn>;
}

interface GameSceneInternals {
    activatablesManager: unknown;
    gameMapFrontWrapper: unknown;
    doAddPlayer(data: { userId: number; position: PositionMessage }): void;
    removeAllRemotePlayers(): void;
}

function createFakePlayer(userId: number, x: number, y: number): FakeRemotePlayer {
    const player: FakeRemotePlayer = {
        userId,
        x,
        y,
        companion: undefined,
        positions: [],
        updatePosition(position) {
            player.positions.push(position);
        },
        destroy: vi.fn(),
    };
    return player;
}

describe("GameScene removeAllRemotePlayers interpolation cleanup", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("keeps drawing frames when remote players are removed while one is still moving", () => {
        const remotePlayers = new Map<number, FakeRemotePlayer>();
        const scene = new GameScene({ id: "test-room" } as unknown as Room, "https://example.com/map.tmj");
        const internals = scene as unknown as GameSceneInternals;

        vi.spyOn(biggestAvailableAreaStore, "recompute").mockImplementation(() => {});
        internals.activatablesManager = { update: () => {} };
        internals.gameMapFrontWrapper = {
            transitioning: false,
            getScriptingVariables: () => ({}),
        };
        internals.doAddPlayer = ({ userId, position }) => {
            const player = createFakePlayer(userId, position.x, position.y);
            remotePlayers.set(userId, player);
            (scene as unknown as { MapPlayersByKey: Map<number, FakeRemotePlayer> }).MapPlayersByKey.set(
                userId,
                player,
            );
        };

        const joined = (userId: number, x: number, y: number): UserJoined => ({
            userId,
            userUuid: `u${userId}`,
            name: `p${userId}`,
            characterTextures: [],
            position: { x, y, direction: PositionMessage_Direction.DOWN, moving: false },
            visitCardUrl: null,
            companionTexture: undefined,
            availabilityStatus: 1,
            outlineColor: undefined,
            variables: new Map(),
        });
        const moved = (userId: number, x: number, y: number): UserMoved => ({
            userId,
            position: { x, y, direction: PositionMessage_Direction.RIGHT, moving: true },
        });

        const repository = scene.getRemotePlayersRepository();
        repository.addPlayer(joined(7, 100, 200));
        scene.update(1_000, 16);
        repository.movePlayer(moved(7, 250, 200));
        scene.update(2_000, 16);
        internals.removeAllRemotePlayers();

        expect(() => scene.update(2_100, 16)).not.toThrow();
        expect(remotePlayers.get(7)?.positions).toHaveLength(1);

        repository.addPlayer(joined(8, 300, 400));
        scene.update(2_200, 16);
        repository.movePlayer(moved(8, 500, 400));
        scene.update(2_300, 16);
        expect(remotePlayers.get(8)?.positions).toHaveLength(1);
    });
});
