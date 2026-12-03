/**
 * This class is in charge of computing the position of all players.
 * Player movement is delayed by 200ms so position depends on ticks.
 */
import { PositionMessage_Direction } from "@workadventure/messages";
import type { HasPlayerMovedInterface } from "../../Api/Events/HasPlayerMovedInterface";
import type { PositionInterface } from "../../Connection/ConnexionModels";
import { PlayerMovement } from "./PlayerMovement";
import { RemoteSampleIntervals } from "./RemoteSampleInterval";

export class PlayersPositionInterpolator {
    playerMovements: Map<number, PlayerMovement> = new Map<number, PlayerMovement>();
    private readonly sampleIntervals = new RemoteSampleIntervals();
    private readonly scratchPosition: HasPlayerMovedInterface = {
        x: 0,
        y: 0,
        oldX: 0,
        oldY: 0,
        direction: PositionMessage_Direction.DOWN,
        moving: false,
    };
    private visitTick = 0;
    private visitCallback: ((position: HasPlayerMovedInterface, userId: number) => void) | undefined;
    private readonly visitMovement = (playerMovement: PlayerMovement, userId: number): void => {
        if (playerMovement.isOutdated(this.visitTick)) {
            this.playerMovements.delete(userId);
        }
        this.visitCallback?.(playerMovement.fillPosition(this.visitTick, this.scratchPosition), userId);
    };

    updatePlayerPosition(userId: number, playerMovement: PlayerMovement): void {
        this.playerMovements.set(userId, playerMovement);
    }

    /**
     * Draws a sample received at `tick` from `current`, over the interval the player's samples are observed to arrive
     * at. A teleport is not drawn as a glide.
     */
    receiveSample(userId: number, current: PositionInterface, tick: number, sample: HasPlayerMovedInterface): void {
        const { duration, snap } = this.sampleIntervals.observe(userId, tick, sample);
        const start = snap ? { x: sample.x, y: sample.y } : current;
        this.updatePlayerPosition(userId, new PlayerMovement(start, tick, sample, tick + duration));
    }

    removePlayer(userId: number): void {
        this.playerMovements.delete(userId);
        this.sampleIntervals.forget(userId);
    }

    getUpdatedPositions(tick: number): Map<number, HasPlayerMovedInterface> {
        const positions = new Map<number, HasPlayerMovedInterface>();
        this.playerMovements.forEach((playerMovement: PlayerMovement, userId: number) => {
            if (playerMovement.isOutdated(tick)) {
                this.playerMovements.delete(userId);
            }
            positions.set(userId, playerMovement.getPosition(tick));
        });
        return positions;
    }

    /**
     * Visits each active player movement without allocating a Map or per-mover position objects.
     * The `position` passed to `callback` is reused across calls and must not be retained past the callback.
     */
    forEachUpdatedPosition(tick: number, callback: (position: HasPlayerMovedInterface, userId: number) => void): void {
        if (this.playerMovements.size === 0) {
            return;
        }
        const previousTick = this.visitTick;
        const previousCallback = this.visitCallback;
        this.visitTick = tick;
        this.visitCallback = callback;
        try {
            this.playerMovements.forEach(this.visitMovement);
        } finally {
            this.visitTick = previousTick;
            this.visitCallback = previousCallback;
        }
    }
}
