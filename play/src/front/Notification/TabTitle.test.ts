// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { get, writable, type Writable } from "svelte/store";
import { startTabTitleOnFirstLeave, startTabTitleUnread, titleWithUnread } from "./TabTitle";

describe("titleWithUnread", () => {
    it("puts the count before the title, and leaves the title alone for none", () => {
        expect(titleWithUnread("Koncluí", 3)).toBe("(3) Koncluí");
        expect(titleWithUnread("Koncluí", 0)).toBe("Koncluí");
        expect(titleWithUnread("Koncluí", -1)).toBe("Koncluí");
    });

    it("caps the count at 99+ and does not leave a trailing space on an empty title", () => {
        expect(titleWithUnread("Koncluí", 99)).toBe("(99) Koncluí");
        expect(titleWithUnread("Koncluí", 100)).toBe("(99+) Koncluí");
        expect(titleWithUnread("", 2)).toBe("(2)");
    });
});

// The tab is hidden or not by the page's own `hidden` and `hasFocus()`, which the tests move, as the browser does.
function setTabState(state: { hidden: boolean; focused: boolean }) {
    vi.spyOn(document, "hidden", "get").mockReturnValue(state.hidden);
    vi.spyOn(document, "hasFocus").mockReturnValue(state.focused);
}
const goOutOfSight = () => {
    setTabState({ hidden: true, focused: false });
    document.dispatchEvent(new Event("visibilitychange"));
};
const comeBack = () => {
    setTabState({ hidden: false, focused: true });
    document.dispatchEvent(new Event("visibilitychange"));
};

describe("the unread count in the tab title", () => {
    let unread: Writable<number>;
    let stop: (() => void) | undefined;

    beforeEach(() => {
        document.title = "Koncluí";
        unread = writable(0);
        setTabState({ hidden: false, focused: true });
    });

    afterEach(() => {
        stop?.();
        stop = undefined;
        vi.restoreAllMocks();
    });

    it("leaves the title alone while the tab is in sight, whatever the count", () => {
        stop = startTabTitleUnread(unread);

        unread.set(3);

        expect(document.title).toBe("Koncluí");
    });

    it("shows the count while the tab is hidden, and follows it", () => {
        stop = startTabTitleUnread(unread);
        goOutOfSight();

        unread.set(3);
        expect(document.title).toBe("(3) Koncluí");

        unread.set(5);
        expect(document.title).toBe("(5) Koncluí");
    });

    it("restores the title when the count returns to zero", () => {
        stop = startTabTitleUnread(unread);
        goOutOfSight();
        unread.set(2);

        unread.set(0);

        expect(document.title).toBe("Koncluí");
    });

    it("restores the title when the member comes back", () => {
        stop = startTabTitleUnread(unread);
        goOutOfSight();
        unread.set(4);
        expect(document.title).toBe("(4) Koncluí");

        comeBack();

        expect(document.title).toBe("Koncluí");
    });

    it("also counts while the tab is visible but has lost the focus", () => {
        stop = startTabTitleUnread(unread);
        unread.set(1);
        expect(document.title).toBe("Koncluí");

        setTabState({ hidden: false, focused: false });
        window.dispatchEvent(new Event("blur"));
        expect(document.title).toBe("(1) Koncluí");

        setTabState({ hidden: false, focused: true });
        window.dispatchEvent(new Event("focus"));
        expect(document.title).toBe("Koncluí");
    });

    it("starts with the count already there when the tab is hidden at once", () => {
        unread.set(7);
        setTabState({ hidden: true, focused: false });

        stop = startTabTitleUnread(unread);

        expect(document.title).toBe("(7) Koncluí");
    });

    it("keeps a name given to the page by somebody else, and does not bring the old one back", () => {
        stop = startTabTitleUnread(unread);
        goOutOfSight();
        unread.set(2);

        document.title = "Sala Azul";
        unread.set(3);

        expect(document.title).toBe("(3) Sala Azul");
        comeBack();
        expect(document.title).toBe("Sala Azul");
    });

    it("stops listening and puts the title back when it is stopped", () => {
        stop = startTabTitleUnread(unread);
        goOutOfSight();
        unread.set(2);
        expect(document.title).toBe("(2) Koncluí");

        stop();
        stop = undefined;
        expect(document.title).toBe("Koncluí");

        unread.set(9);
        document.dispatchEvent(new Event("visibilitychange"));
        expect(document.title).toBe("Koncluí");
    });

    it("never writes the title by itself: only a change of the count or of the tab writes it", () => {
        vi.useFakeTimers();
        try {
            stop = startTabTitleUnread(unread);
            goOutOfSight();
            unread.set(2);
            const write = vi.spyOn(document, "title", "set");

            vi.advanceTimersByTime(60_000);

            expect(write).not.toHaveBeenCalled();
            expect(document.title).toBe("(2) Koncluí");
        } finally {
            vi.useRealTimers();
        }
    });
});

describe("starting the tab title only when the tab first leaves the member's sight", () => {
    let unread: Writable<number>;
    let stop: (() => void) | undefined;
    const settle = () =>
        new Promise<void>((resolve) => {
            setTimeout(resolve, 0);
        });

    beforeEach(() => {
        document.title = "Koncluí";
        unread = writable(3);
        setTabState({ hidden: false, focused: true });
    });

    afterEach(() => {
        stop?.();
        stop = undefined;
        vi.restoreAllMocks();
    });

    it("loads nothing while the tab stays in sight", async () => {
        const load = vi.fn(() => Promise.resolve(unread));

        stop = startTabTitleOnFirstLeave(load, vi.fn());
        await settle();

        expect(load).not.toHaveBeenCalled();
        expect(document.title).toBe("Koncluí");
    });

    it("loads the count once when the tab goes out of sight, and shows it", async () => {
        const load = vi.fn(() => Promise.resolve(unread));
        stop = startTabTitleOnFirstLeave(load, vi.fn());

        goOutOfSight();
        await settle();
        comeBack();
        goOutOfSight();
        await settle();

        expect(load).toHaveBeenCalledTimes(1);
        expect(document.title).toBe("(3) Koncluí");
        expect(get(unread)).toBe(3);
    });

    it("loads the count when the window loses the focus to something else", async () => {
        const load = vi.fn(() => Promise.resolve(unread));
        stop = startTabTitleOnFirstLeave(load, vi.fn());

        setTabState({ hidden: false, focused: false });
        window.dispatchEvent(new Event("blur"));
        await settle();

        expect(load).toHaveBeenCalledTimes(1);
        expect(document.title).toBe("(3) Koncluí");
    });

    it("starts at once for a tab that opens out of sight", async () => {
        setTabState({ hidden: true, focused: false });
        const load = vi.fn(() => Promise.resolve(unread));

        stop = startTabTitleOnFirstLeave(load, vi.fn());
        await settle();

        expect(document.title).toBe("(3) Koncluí");
    });

    it("hands a failure to load the count to the caller", async () => {
        const failure = new Error("chunk failed");
        const onError = vi.fn();
        stop = startTabTitleOnFirstLeave(() => Promise.reject(failure), onError);

        goOutOfSight();
        await settle();

        expect(onError).toHaveBeenCalledWith(failure);
        expect(document.title).toBe("Koncluí");
    });

    it("writes nothing when it is stopped before the count has loaded", async () => {
        let resolveLoad: (store: Writable<number>) => void = () => {};
        stop = startTabTitleOnFirstLeave(
            () =>
                new Promise<Writable<number>>((resolve) => {
                    resolveLoad = resolve;
                }),
            vi.fn(),
        );
        goOutOfSight();

        stop();
        stop = undefined;
        resolveLoad(unread);
        await settle();

        expect(document.title).toBe("Koncluí");
    });
});
