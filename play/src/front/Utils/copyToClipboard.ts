export type CopyResult =
    { readonly ok: true } | { readonly ok: false; readonly reason: "unavailable" | "error"; readonly error?: unknown };

export interface CopyToClipboardOptions {
    /** Optional element whose text children are selected when the clipboard API is unavailable or fails. */
    readonly fallbackElement?: HTMLElement | null;
}

function selectFallbackElement(element: HTMLElement | null | undefined): void {
    if (!element) return;
    const view = element.ownerDocument.defaultView ?? (typeof window !== "undefined" ? window : null);
    const selection = view?.getSelection();
    if (!selection) return;
    selection.selectAllChildren(element);
}

/**
 * Copies `text` to the system clipboard and selects `fallbackElement` when the clipboard cannot be written.
 */
export async function copyToClipboard(text: string, options: CopyToClipboardOptions = {}): Promise<CopyResult> {
    try {
        const clipboard = typeof navigator !== "undefined" ? navigator.clipboard : undefined;
        if (!clipboard || typeof clipboard.writeText !== "function") {
            selectFallbackElement(options.fallbackElement);
            return { ok: false, reason: "unavailable" };
        }
        await clipboard.writeText(text);
        return { ok: true };
    } catch (error) {
        console.error("Failed to copy text to clipboard", error);
        selectFallbackElement(options.fallbackElement);
        return { ok: false, reason: "error", error };
    }
}
