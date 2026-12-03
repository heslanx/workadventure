import { get } from "svelte/store";
import { invitePreferencesStore } from "../../../Stores/InvitePreferencesStore";
import { copyToClipboard } from "../../../Utils/copyToClipboard";
import { inviteLink } from "../../Preferences/domain/mediaChoices";
import { playerPosition, startPositionNames } from "../../Preferences/stores/gameCommands";
import { reportLinkCopied } from "../../Preferences/stores/generalSettings";

// The office link, for the empty office to offer. It is built from the same pieces as the preferences dialog's invite
// (`InviteSection.svelte`) and the office menu's "Share link" row, all of them Preferences', which Presence may read: the
// entrance the guest arrives by, and a walk to where the user stands when the invite options ask for one. The office menu
// is not a domain Presence may import, so this is the one place the pieces are put together on this side.

/** The office link as the invite builds it. It is built when copied, so it carries the position of that moment. */
export function currentOfficeLink(): string {
    const entries = startPositionNames();
    const invite = get(invitePreferencesStore);
    // Upstream names the entrance whenever the map has start positions: the saved one, or the map's first.
    const entry = entries.includes(invite.entryPoint) ? invite.entryPoint : (entries[0] ?? "");
    return inviteLink(window.location, {
        entryPoint: entries.length > 0 ? entry : undefined,
        walkTo: invite.walkAutomatically ? playerPosition() : undefined,
    });
}

/** Copies the office link to the clipboard. It rejects when the browser refuses, and nothing is counted then. */
export async function copyOfficeLink(): Promise<void> {
    const result = await copyToClipboard(currentOfficeLink());
    if (!result.ok) {
        throw result.error instanceof Error ? result.error : new Error(`Clipboard copy ${result.reason}`);
    }
    reportLinkCopied();
}
