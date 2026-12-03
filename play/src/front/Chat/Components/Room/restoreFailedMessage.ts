/**
 * The composer's HTML after a message could not be sent: the text comes back in front of whatever was typed since,
 * so a failed send never loses a draft. `failedText` is what was sent (line breaks as new lines); the composer holds
 * HTML, whose only tag is the line break.
 */
export function restoreFailedMessage(failedText: string, currentHtml: string): string {
    const failedHtml = failedText.replace(/\n/g, "<br>");
    const typedSince = currentHtml
        .replace(/<br\s*\/?>/gi, "")
        .replace(/&nbsp;|\u00a0/g, " ")
        .trim();
    return typedSince.length === 0 ? failedHtml : `${failedHtml}<br>${currentHtml}`;
}
