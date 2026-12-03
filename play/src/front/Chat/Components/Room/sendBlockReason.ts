export type SendBlockReason = "input-disabled" | "uploading" | "link-check" | "files";

/**
 * Why the send button cannot act right now, or undefined when it can. The button stays focusable and says so
 * (aria-disabled plus a visible line), so the first reason is the one the member needs: the others come after it.
 */
export function sendBlockReason({
    isMessageInputDisabled,
    sendingFiles,
    applicationPropertyInProcessing,
    hasFileErrors,
}: {
    isMessageInputDisabled: boolean;
    sendingFiles: boolean;
    applicationPropertyInProcessing: boolean;
    hasFileErrors: boolean;
}): SendBlockReason | undefined {
    if (isMessageInputDisabled) return "input-disabled";
    if (sendingFiles) return "uploading";
    if (applicationPropertyInProcessing) return "link-check";
    if (hasFileErrors) return "files";
    return undefined;
}
