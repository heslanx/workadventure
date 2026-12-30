// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { PositionMessage_Direction } from "@workadventure/messages";
import { GameScene } from "../../../../src/front/Phaser/Game/GameScene";
import type { HasPlayerMovedInterface } from "../../../../src/front/Api/Events/HasPlayerMovedInterface";
import type { Room } from "../../../../src/front/Connection/Room";

const VIEWPORT = { left: 0, top: 0, right: 800, bottom: 600 };

interface GameSceneInternals {
    currentTick: number;
    connection: { sharePosition: ReturnType<typeof vi.fn> };
    getViewport(): typeof VIEWPORT;
    pushPlayerPosition(event: HasPlayerMovedInterface): void;
}

describe("GameScene first walk tick (pushPlayerPosition)", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("shares a first walk heading DOWN without waiting for a turn or stop", () => {
        const sharePosition = vi.fn();
        const scene = new GameScene({ id: "test-room" } as unknown as Room, "https://example.com/map.tmj");
        const internals = scene as unknown as GameSceneInternals;
        internals.connection = { sharePosition };
        internals.getViewport = () => VIEWPORT;

        for (let tick = 10_000; tick <= 10_600; tick += 100) {
            internals.currentTick = tick;
            internals.pushPlayerPosition({
                x: tick - 10_000,
                y: 0,
                direction: PositionMessage_Direction.DOWN,
                moving: true,
            });
        }

        expect(sharePosition.mock.calls.map(([x, , direction, moving]) => ({ x, direction, moving }))).toEqual([
            { x: 0, direction: PositionMessage_Direction.DOWN, moving: true },
            { x: 200, direction: PositionMessage_Direction.DOWN, moving: true },
            { x: 400, direction: PositionMessage_Direction.DOWN, moving: true },
            { x: 600, direction: PositionMessage_Direction.DOWN, moving: true },
        ]);
    });
});
