// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import { get } from "svelte/store";
import { shortcutOverridesStore, shortcutsStore } from "../../../Stores/ShortcutsStore";
import ShortcutsPane from "./ShortcutsPane.svelte";

// The shortcut recorder against upstream's real shortcut store: what it records, what it refuses and why, the
// replace that moves keys over, and where the focus goes when the button under it vanishes.

vi.mock("../../../../i18n/i18n-svelte", async () => {
    const { readable } = await import("svelte/store");
    const path = (keys: string[]): unknown =>
        new Proxy(() => keys.join("."), {
            get: (_target, key) => (typeof key === "string" ? path([...keys, key]) : undefined),
        });
    return { LL: readable(path([])), locale: readable("en-US") };
});
vi.mock("../../../WebRtc/DeviceUtils", () => ({ isMac: () => false }));

const T = "konclui.preferences.shortcuts";

describe("the shortcut recorder", () => {
    const target = document.createElement("div");
    let pane: ReturnType<typeof mount> | undefined;
    let assign: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
        shortcutOverridesStore.resetAll();
        assign = vi.spyOn(shortcutOverridesStore, "assign");
        document.body.append(target);
        pane = mount(ShortcutsPane, { target });
        flushSync();
    });

    afterEach(async () => {
        const mounted = pane;
        pane = undefined;
        if (mounted) await unmount(mounted);
        target.replaceChildren();
        vi.restoreAllMocks();
        shortcutOverridesStore.resetAll();
        localStorage.clear();
    });

    /** The row of an action, by its title. */
    function row(action: string): HTMLElement {
        const title = [...target.querySelectorAll("b")].find((element) => element.textContent === `${T}.${action}`);
        const item = title?.closest<HTMLElement>(".k-pref-item");
        if (!item) throw new Error(`no row for ${action}`);
        return item;
    }

    function button(action: string, text: string): HTMLButtonElement | undefined {
        return [...row(action).querySelectorAll("button")].find((element) => element.textContent === `${T}.${text}`);
    }

    function changeButton(action: string): HTMLButtonElement {
        const found = [...row(action).querySelectorAll("button")].find(
            (element) => element.textContent === `${T}.change` || element.textContent === `${T}.pressKeys`,
        );
        if (!found) throw new Error(`no change button for ${action}`);
        return found;
    }

    function record(action: string, init: KeyboardEventInit): KeyboardEvent {
        const change = changeButton(action);
        change.focus();
        change.click();
        flushSync();
        const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
        change.dispatchEvent(event);
        flushSync();
        return event;
    }

    const alert = (action: string) => row(action).querySelector('[role="alert"]')?.textContent;

    it("records the keys pressed on the Change button as the action's new shortcut", () => {
        record("follow", { key: "k", code: "KeyK", ctrlKey: true });

        expect(assign).toHaveBeenCalledWith("follow", {
            code: "KeyK",
            label: "K",
            mod: true,
            alt: false,
            shift: false,
        });
        expect(get(shortcutsStore).follow?.code).toBe("KeyK");
    });

    it("lets Tab leave the button instead of recording it", () => {
        const event = record("follow", { key: "Tab", code: "Tab" });

        expect(event.defaultPrevented).toBe(false);
        expect(assign).not.toHaveBeenCalled();
        expect(changeButton("follow").textContent).toBe(`${T}.change`);
        expect(alert("follow")).toBeUndefined();
    });

    it("refuses keys the browser keeps for itself", () => {
        record("follow", { key: "t", code: "KeyT", ctrlKey: true });

        expect(alert("follow")).toBe(`${T}.reserved`);
        expect(assign).not.toHaveBeenCalled();
    });

    it("refuses a key a fixed shortcut uses", () => {
        record("follow", { key: " ", code: "Space" });

        expect(alert("follow")).toBe(`${T}.fixedTaken`);
        expect(assign).not.toHaveBeenCalled();
    });

    it("offers to move keys another action uses, and keeps the focus on the row when Replace goes", () => {
        record("follow", { key: "c", code: "KeyC" });
        expect(alert("follow")).toBe(`${T}.taken`);
        expect(assign).not.toHaveBeenCalled();

        const replace = button("follow", "replace");
        replace?.focus();
        replace?.click();
        flushSync();

        expect(assign).toHaveBeenCalledWith(
            "follow",
            { code: "KeyC", label: "C", mod: false, alt: false, shift: false },
            "openChat",
        );
        expect(get(shortcutsStore).openChat).toBeNull();
        expect(button("follow", "replace")).toBeUndefined();
        expect(document.activeElement).toBe(changeButton("follow"));
    });

    it("keeps the focus on the row when its Reset button goes", () => {
        record("follow", { key: "k", code: "KeyK", ctrlKey: true });
        const reset = button("follow", "reset");
        reset?.focus();

        reset?.click();
        flushSync();

        expect(get(shortcutsStore).follow?.code).toBe("KeyF");
        expect(button("follow", "reset")).toBeUndefined();
        expect(document.activeElement).toBe(changeButton("follow"));
    });

    describe("a reset, which throws the user's keys away", () => {
        const custom = { code: "KeyK", label: "K", mod: true, alt: false, shift: false };
        /** The item of the reset of all, whatever its title says now (a Use it here and a reset change it). */
        const tail = () => {
            const item = target.querySelector<HTMLElement>(".k-pref-item:has([role=status])");
            if (!item) throw new Error("no reset item");
            return item;
        };
        const status = () => tail().querySelector('[role="status"]')?.textContent;
        const resetAll = () => tail().querySelector<HTMLButtonElement>(`[aria-label="${T}.resetAll"]`);
        const undo = () =>
            [...tail().querySelectorAll("button")].find((element) => element.textContent === `${T}.undo`);

        /** Presses a button the test looked up: `querySelector` gives null and `find` gives undefined when it is gone. */
        function press(element: HTMLButtonElement | null | undefined): void {
            if (!element) throw new Error("no button to press");
            element.focus();
            element.click();
            flushSync();
        }

        it("offers the reset of all as a button that says what it does, not as a row that opens something", () => {
            expect(target.querySelector(".k-pref-item:has([role=status])")).toBeNull();

            record("openChat", { key: "k", code: "KeyK", ctrlKey: true });

            expect(target.querySelector(".k-pref-row")).toBeNull();
            expect(resetAll()?.textContent).toBe(`${T}.reset`);
            expect(resetAll()?.classList.contains("danger")).toBe(true);
            expect(status()).toContain(`${T}.resetAllHint`);
            expect(undo()).toBeUndefined();
        });

        it("resets all, says so, and puts the focus on Undo, which took the button's place", () => {
            record("openChat", { key: "k", code: "KeyK", ctrlKey: true });
            record("follow", { key: "j", code: "KeyJ" });

            press(resetAll());

            expect(get(shortcutOverridesStore)).toEqual({});
            expect(tail().querySelector(`[aria-label="${T}.resetAll"]`)).toBeNull();
            expect(tail().querySelector('[role="status"]')?.textContent).toContain(`${T}.resetAllDone`);
            expect(tail().querySelector('[role="status"]')?.textContent).toContain(`${T}.undoHint`);
            expect(undo()?.tabIndex).toBe(0);
            expect(document.activeElement).toBe(undo());
        });

        it("undoes the reset of all: every binding is back, and the focus is on the reset again", () => {
            record("follow", { key: "c", code: "KeyC" });
            press(button("follow", "replace"));
            const before = get(shortcutOverridesStore);
            expect(before).toEqual({ openChat: null, follow: { ...custom, code: "KeyC", label: "C", mod: false } });
            press(resetAll());

            press(undo());

            expect(get(shortcutOverridesStore)).toEqual(before);
            expect(undo()).toBeUndefined();
            expect(status()).toContain(`${T}.undone`);
            expect(document.activeElement).toBe(resetAll());
        });

        it("undoes the reset of one shortcut, from the row it was pressed on", () => {
            record("follow", { key: "k", code: "KeyK", ctrlKey: true });
            press(button("follow", "reset"));
            expect(get(shortcutsStore).follow?.code).toBe("KeyF");
            expect(tail().querySelector('[role="status"]')?.textContent).toContain(`${T}.resetDone`);

            press(undo());

            expect(get(shortcutOverridesStore)).toEqual({ follow: custom });
            expect(undo()).toBeUndefined();
            expect(document.activeElement).toBe(changeButton("follow"));
        });

        describe("Use it here, which leaves another action without a shortcut", () => {
            const chat = { code: "KeyC", label: "C", mod: false, alt: false, shift: false };

            /** Records C for Follow, which Open the chat has, and presses Use it here. */
            function takeTheKeysOfOpenChat(): void {
                record("follow", { key: "c", code: "KeyC" });
                press(button("follow", "replace"));
            }

            it("says which action lost its shortcut and offers Undo", () => {
                takeTheKeysOfOpenChat();

                expect(get(shortcutOverridesStore)).toEqual({ openChat: null, follow: chat });
                expect(tail().querySelector('[role="status"]')?.textContent).toContain(`${T}.replaceDone`);
                expect(tail().querySelector('[role="status"]')?.textContent).toContain(`${T}.undoHint`);
                expect(undo()).toBeDefined();
            });

            it("gives the keys back with Undo: both actions have what they had, and the focus is on the row", () => {
                takeTheKeysOfOpenChat();

                press(undo());

                expect(get(shortcutOverridesStore)).toEqual({});
                expect(get(shortcutsStore).openChat?.code).toBe("KeyC");
                expect(get(shortcutsStore).follow?.code).toBe("KeyF");
                expect(undo()).toBeUndefined();
                expect(document.activeElement).toBe(changeButton("follow"));
            });

            it("still says the keys are back when Undo lands on the defaults, where there is nothing left to reset", () => {
                takeTheKeysOfOpenChat();

                press(undo());

                expect(status()?.trim()).toBe(`${T}.undone`);
                expect(resetAll()).toBeNull();
                expect(undo()).toBeUndefined();

                record("follow", { key: "j", code: "KeyJ" });

                expect(status()).toContain(`${T}.resetAllHint`);
            });

            it("gives back the custom keys the action that lost its shortcut had", () => {
                record("openChat", { key: "j", code: "KeyJ" });
                const before = get(shortcutOverridesStore);
                record("follow", { key: "j", code: "KeyJ" });
                press(button("follow", "replace"));
                expect(get(shortcutsStore).openChat).toBeNull();

                press(undo());

                expect(get(shortcutOverridesStore)).toEqual(before);
                expect(get(shortcutsStore).openChat?.code).toBe("KeyJ");
            });

            it("keeps Undo until another shortcut changes", () => {
                takeTheKeysOfOpenChat();
                expect(undo()).toBeDefined();

                record("rotatePlayer", { key: "k", code: "KeyK", ctrlKey: true });

                expect(undo()).toBeUndefined();
            });
        });

        it("keeps Undo until another shortcut changes", () => {
            record("follow", { key: "k", code: "KeyK", ctrlKey: true });
            press(resetAll());
            expect(undo()).toBeDefined();

            record("openChat", { key: "j", code: "KeyJ" });

            expect(undo()).toBeUndefined();
            expect(get(shortcutOverridesStore)).toEqual({
                openChat: { code: "KeyJ", label: "J", mod: false, alt: false, shift: false },
            });
        });

        it("does not undo on the second press of the double click that reset", () => {
            record("follow", { key: "k", code: "KeyK", ctrlKey: true });
            press(resetAll());

            undo()?.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 2 }));
            flushSync();

            expect(get(shortcutOverridesStore)).toEqual({});
            expect(undo()).toBeDefined();
        });

        it("says why when Undo fails, aloud, and keeps Undo for another try", () => {
            record("follow", { key: "k", code: "KeyK", ctrlKey: true });
            press(resetAll());
            const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
            const refuse = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
                throw new Error("quota");
            });

            press(undo());

            expect(tail().querySelector('[role="alert"]')?.textContent).toBe(`${T}.undoFailed`);
            expect(error).toHaveBeenCalled();
            expect(undo()).toBeDefined();

            refuse.mockRestore();
            press(undo());

            expect(get(shortcutOverridesStore)).toEqual({ follow: custom });
            expect(target.querySelector(".k-pref-item:has([role=status]) [role=alert]")).toBeNull();
        });

        it("says why when the reset itself fails, and offers no Undo for what did not happen", () => {
            record("follow", { key: "k", code: "KeyK", ctrlKey: true });
            const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
            vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
                throw new Error("quota");
            });

            press(resetAll());

            expect(tail().querySelector('[role="alert"]')?.textContent).toBe(`${T}.resetFailed`);
            expect(error).toHaveBeenCalled();
            expect(get(shortcutOverridesStore)).toEqual({ follow: custom });
            expect(undo()).toBeUndefined();
        });
    });
});
