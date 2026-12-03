import { writable, type Readable } from "svelte/store";

// The row that asks "leave the office?" before it acts. Only one asks at a time, and none stays asking when the
// dialog closes or its section changes: a question left open from before would be answered by a press made on
// something else.

const asked = writable<string | undefined>(undefined);

/** The id of the row whose question is open, if any. */
export const askedToLeave: Readable<string | undefined> = { subscribe: asked.subscribe };

/** Opens the question of a row, and closes the one that was open. */
export function askToLeave(id: string): void {
    asked.set(id);
}

/** Closes the question of a row; with no id, whichever is open. */
export function stopAsking(id?: string): void {
    asked.update((current) => (id === undefined || current === id ? undefined : current));
}
