import type { Readable } from "svelte/store";
import { openDirectChatRoom, openingDirectChatIdsStore } from "../../../Chat/Utils";
import { isMatrixChatEnabledStore } from "../../../Stores/ChatStore";
import { copyToClipboard } from "../../../Utils/copyToClipboard";

// What a person's row can do besides walking to them. Both go through what upstream already has, so nothing here talks to
// the chat or the clipboard in a way of its own.

/** The room has a chat to write in. */
export const chatEnabledStore: Readable<boolean> = { subscribe: isMatrixChatEnabledStore.subscribe };

/** The chat accounts whose conversation is being opened: the row says so while it takes a moment. */
export const openingChatIdsStore: Readable<ReadonlySet<string>> = { subscribe: openingDirectChatIdsStore.subscribe };

/**
 * Opens the direct conversation with a person, in the chat panel: upstream's own entry for it (the user list's send
 * button). It asks to sign in when the player has no account, and warns when the conversation could not be opened, so a
 * failure is never silent here.
 */
export function messagePerson(person: { readonly chatId: string; readonly name: string }): void {
    openDirectChatRoom(person.chatId, person.name).catch((error: unknown) => {
        console.error("[konclui] presence: could not open the conversation with the person", error);
    });
}

/** Copies a name to the clipboard. It rejects when the browser refuses, so the caller can say so. */
export async function copyPersonName(name: string): Promise<void> {
    const result = await copyToClipboard(name);
    if (!result.ok) {
        throw result.error instanceof Error ? result.error : new Error(`Clipboard copy ${result.reason}`);
    }
}
