import { get } from "svelte/store";
import { gameSceneStore } from "../../../Stores/GameSceneStore";
import { hasMovedEventName } from "../../../Phaser/Player/Player";
import type { PresenceCommands, WalkOutcome, WalkTarget } from "../stores/presenceCommands";

// The way upstream's user list walks to a person ("Talk to", `UserActionButton.svelte`): the connection asks the back
// where the person is (`AskPosition`, the default `MOVE` kind) and the client walks to the position that comes back
// (`RoomConnection` handles `moveToPositionMessage`). It works for anyone in the room, in view or not, which is what a
// list of the whole world needs: the client holds a position only for the people in its area of interest.
//
// What became of the walk is read from outside, because `RoomConnection` keeps the result of the scene's `moveTo` to
// itself (a rejection is a console warning there). Two things can be seen:
// - the answer: the back sends the position, or nothing at all when the person is not in the room;
// - the start: the player emits `hasMoved` on every frame of a path it follows, and holds the path it follows.
// So "started" is a new path being followed after the answer, and the two failures are the two waits that ran out. Why
// a walk did not start, and a walk that ends before it arrives, cannot be told from here.

let stopWaiting: (() => void) | undefined;

function walkTo(target: WalkTarget, report: (outcome: WalkOutcome) => void): void {
    const scene = get(gameSceneStore);
    const connection = scene?.connection;
    if (scene === undefined || connection === undefined) {
        throw new Error("[konclui] presence: there is no connection to ask for a position");
    }
    // One walk is waited for at a time: asking for another lets the earlier one go, unreported.
    stopWaiting?.();

    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopListening: (() => void) | undefined;
    const stop = (): void => {
        if (timer !== undefined) clearTimeout(timer);
        timer = undefined;
        stopListening?.();
        stopListening = undefined;
        if (stopWaiting === stop) stopWaiting = undefined;
    };
    const settle = (outcome: WalkOutcome): void => {
        stop();
        report(outcome);
    };
    stopWaiting = stop;

    const answer = connection.moveToPositionMessageStream.subscribe((message) => {
        if (message.position === undefined) return;
        // The connection has just handed the position to the scene, which is looking for the path.
        stop();
        stopWaiting = stop;
        const player = scene.CurrentPlayer;
        // A path the player already follows is not this walk: the walk has started when the destination is a new one.
        const earlier = player.getPathAhead().at(-1);
        const onMoved = (event: { moving: boolean }): void => {
            const destination = player.getPathAhead().at(-1);
            if (event.moving && destination !== undefined && destination !== earlier) settle("started");
        };
        player.on(hasMovedEventName, onMoved);
        stopListening = () => player.off(hasMovedEventName, onMoved);
        // Finding the path takes a few frames: three seconds without a step is a walk that did not start.
        timer = setTimeout(() => settle("notStarted"), 3000);
    });
    stopListening = () => answer.unsubscribe();
    // The back answers in one round trip, or never.
    timer = setTimeout(() => settle("notFound"), 5000);

    try {
        connection.emitAskPosition(target.uuid, target.playUri);
    } catch (error) {
        stop();
        throw error;
    }
}

export const presenceActions: PresenceCommands = { walkTo };
