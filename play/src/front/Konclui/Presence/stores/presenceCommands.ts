import { writable, type Readable } from "svelte/store";
import type { WalkNotice } from "../domain/walkNotice";

// What the people panel asks of the game. The components may not reach the Phaser layer (AGENTS.md, layer table), so
// `installKonclui()` hands the Phaser implementation (`phaser/presenceActions.ts`) to this registry and the panel calls
// it from here, the way the dock calls its desk commands.

/** A person to walk to: what the server finds them by. */
export interface WalkTarget {
    readonly uuid: string;
    /** The room the person is in, which the server looks in. */
    readonly playUri: string;
}

/**
 * What became of a walk that was asked for, as far as the scene can see it:
 * - `started`: the server said where the person is and the player is walking there;
 * - `notFound`: the server did not say where the person is (it stays silent when the person left the room);
 * - `notStarted`: the server answered and the player did not start to walk (no path from here, a blocked area).
 */
export type WalkOutcome = "started" | "notFound" | "notStarted";

export interface PresenceCommands {
    /**
     * Asks the server where the person is and walks the player there: the way upstream's user list does it ("Talk to").
     * It returns once the request is sent, and throws when it cannot be sent. `report` is called once, later, with what
     * became of the walk.
     */
    walkTo(target: WalkTarget, report: (outcome: WalkOutcome) => void): void;
}

let installed: PresenceCommands | undefined;

export function installPresenceCommands(commands: PresenceCommands): void {
    installed = commands;
}

// The notice is a union with one member per kind (`domain/walkNotice.ts`), so a test of `kind` narrows it.
export type { WalkFailure, WalkNotice } from "../domain/walkNotice";

const notice = writable<WalkNotice | undefined>(undefined);

/** The notice the panel announces, `undefined` when there is none. */
export const walkNoticeStore: Readable<WalkNotice | undefined> = { subscribe: notice.subscribe };

let fadeTimer: ReturnType<typeof setTimeout> | undefined;
// The walk the notice is about. A report of an earlier walk, or one that comes after the notice was cleared, says nothing.
let currentWalk = 0;

function say(next: WalkNotice | undefined): void {
    if (fadeTimer !== undefined) clearTimeout(fadeTimer);
    fadeTimer = undefined;
    notice.set(next);
    if (next?.kind === "going") {
        fadeTimer = setTimeout(() => {
            fadeTimer = undefined;
            notice.set(undefined);
        }, 6000);
    }
}

/** Clears the notice at once: the panel closed, and what it said is no longer about anything on screen. */
export function clearWalkNotice(): void {
    currentWalk += 1;
    say(undefined);
}

/**
 * Walks to a person. It says at once that it is looking for them, so a press is never met with silence, and then what the
 * scene reports: "going" once the player walks, or why the walk did not happen and what to do.
 */
export function goToPerson(person: WalkTarget & { readonly name: string }): void {
    currentWalk += 1;
    const walk = currentWalk;
    say({ kind: "asking", name: person.name });
    try {
        if (installed === undefined) throw new Error("[konclui] presence: the presence commands are not installed");
        installed.walkTo(person, (outcome) => {
            if (walk !== currentWalk) return;
            say(
                outcome === "started"
                    ? { kind: "going", name: person.name }
                    : { kind: "failed", name: person.name, reason: outcome },
            );
        });
    } catch (error) {
        console.error("[konclui] presence: could not ask where the person is", error);
        say({ kind: "failed", name: person.name, reason: "unsent" });
    }
}
