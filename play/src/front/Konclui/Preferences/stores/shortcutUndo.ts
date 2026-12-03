import { get } from "svelte/store";
import {
    defaultShortcuts,
    editableShortcutActions,
    sameBinding,
    shortcutOverridesStore,
    type KeyBinding,
    type ShortcutAction,
} from "../../../Stores/ShortcutsStore";

// The step back from a reset of the shortcuts. Upstream's store has no "put these back": it assigns one binding
// (optionally taking the keys from another action, which is left without a shortcut) and resets. The restore below
// goes through those, so it writes what the editor itself would, and then checks the store holds the snapshot.

/** What the user changed: a binding, or `null` for an action left without a shortcut. */
export type ShortcutSnapshot = Partial<Record<ShortcutAction, KeyBinding | null>>;

export function takeShortcutSnapshot(): ShortcutSnapshot {
    return { ...get(shortcutOverridesStore) };
}

function holds(snapshot: ShortcutSnapshot): boolean {
    const current: ShortcutSnapshot = get(shortcutOverridesStore);
    return editableShortcutActions.every((action) => {
        const now = current[action];
        const then = snapshot[action];
        if (now === undefined || now === null || then === undefined || then === null) return now === then;
        return sameBinding(now, then) && now.label === then.label;
    });
}

/**
 * Puts the user's shortcuts back as `snapshot` has them. It throws when the browser refuses to save them or when the
 * store does not hold the snapshot afterwards; the caller says so.
 */
export function restoreShortcutSnapshot(snapshot: ShortcutSnapshot): void {
    const unbound = editableShortcutActions.filter((action) => snapshot[action] === null);
    // An action is left without a shortcut only when another one takes its keys, so one that keeps a shortcut lends
    // itself for that, and gets its own state back below.
    const lender = editableShortcutActions.find((action) => snapshot[action] !== null);
    if (unbound.length > 0 && lender === undefined) {
        throw new Error("No shortcut is left to restore the unbound actions through");
    }

    shortcutOverridesStore.resetAll();
    if (lender !== undefined) {
        for (const action of unbound) {
            shortcutOverridesStore.assign(lender, snapshot[lender] ?? defaultShortcuts[lender], action);
        }
    }
    for (const action of editableShortcutActions) {
        const binding = snapshot[action];
        if (binding) shortcutOverridesStore.assign(action, binding);
    }
    if (lender !== undefined && unbound.length > 0 && snapshot[lender] === undefined) {
        shortcutOverridesStore.reset(lender);
    }

    if (!holds(snapshot)) throw new Error("The shortcuts are not the ones from before the reset");
}
