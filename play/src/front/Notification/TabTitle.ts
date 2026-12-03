import type { Readable, Unsubscriber } from "svelte/store";

// The unread chat count in the browser tab's title, "(3) Office", while the tab is out of sight: with the system
// notifications off by default, the tab strip is the one signal a member who works in another tab has. It is written
// only on a change of the count or of the tab's visibility or focus (no polling), and the count leaves the title when
// the member comes back or reads everything.

const MAX_SHOWN = 99;

/** "(3) Office" for 3 unread, "(99+) Office" above 99, the base alone for none. */
export function titleWithUnread(base: string, unread: number): string {
    if (!(unread > 0)) {
        return base;
    }
    const shown = unread > MAX_SHOWN ? `${MAX_SHOWN}+` : String(unread);
    return base === "" ? `(${shown})` : `(${shown}) ${base}`;
}

/** What the title writer needs of the page: the real ones in a browser, fakes in a test. */
export interface TabTitleHost {
    document: Pick<Document, "title" | "hidden" | "hasFocus" | "addEventListener" | "removeEventListener">;
    window: Pick<Window, "addEventListener" | "removeEventListener">;
}

function browserHost(): TabTitleHost | undefined {
    return typeof document === "undefined" || typeof window === "undefined" ? undefined : { document, window };
}

function isOutOfSight(doc: TabTitleHost["document"]): boolean {
    return doc.hidden || !doc.hasFocus();
}

/**
 * Keeps the unread count in the tab's title while the tab is hidden or has no focus, and restores the title when it
 * is back in sight or the count is zero. It is the one writer of the title: if something else renames the page, that
 * name becomes the base and is never overwritten with an old one. Returns what stops it and restores the title.
 */
export function startTabTitleUnread(
    unread: Readable<number>,
    host: TabTitleHost | undefined = browserHost(),
): Unsubscriber {
    if (host === undefined) {
        return () => {};
    }
    const { document: doc, window: win } = host;
    let count = 0;
    let baseTitle = doc.title;
    // What the title was after our last write: a different title now was written by somebody else.
    let written = doc.title;

    const render = () => {
        if (doc.title !== written) {
            baseTitle = doc.title;
        }
        const next = isOutOfSight(doc) ? titleWithUnread(baseTitle, count) : baseTitle;
        if (doc.title !== next) {
            doc.title = next;
        }
        // Read back: the browser normalises the spaces of a title it is given.
        written = doc.title;
    };

    doc.addEventListener("visibilitychange", render);
    win.addEventListener("focus", render);
    win.addEventListener("blur", render);
    const unsubscribe = unread.subscribe((value) => {
        count = value;
        render();
    });

    return () => {
        unsubscribe();
        doc.removeEventListener("visibilitychange", render);
        win.removeEventListener("focus", render);
        win.removeEventListener("blur", render);
        if (doc.title === written) {
            doc.title = baseTitle;
        }
    };
}

/**
 * Starts {@link startTabTitleUnread} the first time the tab leaves the member's sight (or at once if it already is
 * out of it), so a member who never leaves the tab costs nothing. The count comes from `loadUnread`, which a caller
 * may load late. A failure to load it is handed to `onError`. Returns what stops everything.
 */
export function startTabTitleOnFirstLeave(
    loadUnread: () => Promise<Readable<number>>,
    onError: (error: unknown) => void,
    host: TabTitleHost | undefined = browserHost(),
): Unsubscriber {
    if (host === undefined) {
        return () => {};
    }
    const { document: doc, window: win } = host;
    let cancelled = false;
    let stopTitle: Unsubscriber | undefined;

    const stopWaiting = () => {
        doc.removeEventListener("visibilitychange", begin);
        win.removeEventListener("blur", begin);
    };

    function begin() {
        stopWaiting();
        loadUnread()
            .then((unread) => {
                if (!cancelled) {
                    stopTitle = startTabTitleUnread(unread, host);
                }
            })
            .catch(onError);
    }

    if (isOutOfSight(doc)) {
        begin();
    } else {
        doc.addEventListener("visibilitychange", begin);
        win.addEventListener("blur", begin);
    }

    return () => {
        cancelled = true;
        stopWaiting();
        stopTitle?.();
    };
}
