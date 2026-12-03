import { derived, get, writable, type Readable } from "svelte/store";

export interface CommandPaletteState {
    readonly open: boolean;
    readonly opener: HTMLElement | undefined;
}

const state = writable<CommandPaletteState>({ open: false, opener: undefined });

/** Whether the quick-command palette is currently open. */
export const commandPaletteStore: Readable<CommandPaletteState> = { subscribe: state.subscribe };

export const commandPaletteOpenStore: Readable<boolean> = derived(state, (current) => current.open);

function focusedControl(): HTMLElement | undefined {
    const active = document.activeElement;
    return active instanceof HTMLElement && active !== document.body ? active : undefined;
}

/** Opens the command palette, saving the control to restore focus to when closed. */
export function openCommandPalette(opener?: HTMLElement): void {
    state.update((current) => ({
        open: true,
        opener: current.open ? current.opener : (opener ?? focusedControl()),
    }));
}

/** Closes the command palette and restores focus to its opener when requested. */
export function closeCommandPalette(options: { returnFocus?: boolean } = {}): void {
    const current = get(state);
    if (!current.open) return;
    const { returnFocus = true } = options;
    const target = current.opener;
    state.set({ open: false, opener: undefined });
    if (returnFocus && target?.isConnected) {
        target.focus();
    }
}

/** Toggles the command palette open or closed. */
export function toggleCommandPalette(opener?: HTMLElement): void {
    if (get(state).open) {
        closeCommandPalette({ returnFocus: true });
    } else {
        openCommandPalette(opener);
    }
}
