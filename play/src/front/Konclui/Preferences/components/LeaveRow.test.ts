// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import { get, type Writable } from "svelte/store";
import { isInActiveConversationStore } from "../../../Stores/StreamableCollectionStore";
import { askedToLeave, stopAsking } from "../stores/leaveGuard";
import LeaveRow from "./LeaveRow.svelte";

// A row that takes the member out of the office asks first, in the dialog, and says what will happen. It does nothing
// until the member confirms, answers with the safe button first, and gives the focus back to its own row.

// A key reads as its path, and a call with values as the path and the values, so that a test sees what a text was
// given.
vi.mock("../../../../i18n/i18n-svelte", async () => {
    const { readable } = await import("svelte/store");
    const path = (keys: string[]): unknown =>
        new Proxy((values?: unknown) => keys.join(".") + (values === undefined ? "" : JSON.stringify(values)), {
            get: (_target, key) => (typeof key === "string" ? path([...keys, key]) : undefined),
        });
    return { LL: readable(path([])), locale: readable("en-US") };
});
vi.mock("../../../Stores/StreamableCollectionStore", async () => {
    const { writable } = await import("svelte/store");
    return { isInActiveConversationStore: writable(false) };
});

/** What a test gives a row: what it goes out to do, or that it ends the session. */
type Row = { title?: string; danger?: boolean } & ({ reason: string } | { endsSession: true });

const L = "konclui.preferences.leave";
const conversation = isInActiveConversationStore as unknown as Writable<boolean>;

describe("a row that leaves the office", () => {
    let mounted: ReturnType<typeof mount>[] = [];
    let onconfirm: Mock<() => void>;

    beforeEach(() => {
        onconfirm = vi.fn<() => void>();
        conversation.set(false);
    });

    afterEach(async () => {
        const shown = mounted;
        mounted = [];
        await Promise.all(shown.map((instance) => unmount(instance)));
        document.body.replaceChildren();
        stopAsking();
    });

    /** A row in a container of its own, so that two rows can be on the screen. */
    function show(row: Row): HTMLElement {
        const target = document.createElement("div");
        document.body.append(target);
        mounted.push(mount(LeaveRow, { target, props: { title: "Customize avatar", ...row, onconfirm } }));
        flushSync();
        return target;
    }

    const avatar = { reason: "edit your avatar" };
    const row = (target: HTMLElement) => target.querySelector<HTMLButtonElement>(".k-pref-row");
    const question = (target: HTMLElement) => target.querySelector<HTMLElement>('[role="group"]');
    const buttons = (target: HTMLElement) => [...(question(target)?.querySelectorAll("button") ?? [])];
    const stay = (target: HTMLElement) => buttons(target)[0];
    const confirm = (target: HTMLElement) => buttons(target)[1];
    function press(element: HTMLElement | undefined): void {
        if (!element) throw new Error("nothing to press");
        element.focus();
        element.click();
        flushSync();
    }

    it("is marked as a row that leaves the office, and asks nothing until it is pressed", () => {
        const target = show(avatar);

        expect(row(target)?.dataset.kind).toBe("leaves");
        expect(question(target)).toBeNull();
    });

    it("does not leave when pressed: it says what will happen, with the reason, and the focus is on the safe button", () => {
        const target = show(avatar);

        press(row(target) ?? undefined);

        expect(onconfirm).not.toHaveBeenCalled();
        expect(question(target)?.textContent).toContain(`${L}.consequence{"reason":"edit your avatar"}`);
        expect(stay(target)?.textContent?.trim()).toBe(`${L}.stay`);
        expect(confirm(target)?.textContent?.trim()).toBe(`${L}.confirm{"reason":"edit your avatar"}`);
        expect(document.activeElement).toBe(stay(target));
    });

    it("names the question for assistive technology by its own sentence", () => {
        const target = show(avatar);
        press(row(target) ?? undefined);

        const group = question(target);
        const label = document.getElementById(group?.getAttribute("aria-labelledby") ?? "");

        expect(label?.textContent).toContain(`${L}.consequence`);
    });

    it("says it leaves the conversation too while one is going on", () => {
        conversation.set(true);
        const target = show(avatar);

        press(row(target) ?? undefined);

        expect(question(target)?.textContent).toContain(`${L}.consequenceInConversation{"reason":"edit your avatar"}`);
        expect(question(target)?.textContent).not.toContain(`${L}.consequence{`);
    });

    it("asks even when no conversation is known: nothing proves the member is alone", () => {
        conversation.set(false);
        const target = show(avatar);

        press(row(target) ?? undefined);

        expect(question(target)).not.toBeNull();
        expect(onconfirm).not.toHaveBeenCalled();
    });

    it("leaves only when the member confirms, once, and closes the question", () => {
        const target = show(avatar);
        press(row(target) ?? undefined);

        press(confirm(target));

        expect(onconfirm).toHaveBeenCalledOnce();
        expect(question(target)).toBeNull();
    });

    it("stays when the member says so: nothing runs, and the focus is back on the row", () => {
        const target = show(avatar);
        press(row(target) ?? undefined);

        press(stay(target));

        expect(onconfirm).not.toHaveBeenCalled();
        expect(question(target)).toBeNull();
        expect(document.activeElement).toBe(row(target));
    });

    it.each([0, 1])("answers Escape on button %i as staying, and does not let the dialog close too", (index) => {
        const target = show(avatar);
        const reachedTheDialog = vi.fn();
        document.body.addEventListener("keydown", reachedTheDialog);
        try {
            press(row(target) ?? undefined);

            const button = buttons(target)[index];
            button?.focus();
            const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
            button?.dispatchEvent(event);
            flushSync();

            expect(event.defaultPrevented).toBe(true);
            expect(reachedTheDialog).not.toHaveBeenCalled();
            expect(question(target)).toBeNull();
            expect(onconfirm).not.toHaveBeenCalled();
            expect(document.activeElement).toBe(row(target));
        } finally {
            document.body.removeEventListener("keydown", reachedTheDialog);
        }
    });

    it("keeps one question open at a time: asking on another row closes the first", () => {
        const first = show(avatar);
        const second = show({ title: "Companion", reason: "choose your companion" });

        press(row(first) ?? undefined);
        expect(question(first)).not.toBeNull();
        press(row(second) ?? undefined);

        expect(question(first)).toBeNull();
        expect(question(second)).not.toBeNull();
    });

    it("closes its question when the section goes", async () => {
        const target = show(avatar);
        press(row(target) ?? undefined);
        expect(get(askedToLeave)).toBeDefined();

        const [instance] = mounted;
        mounted = [];
        if (instance) await unmount(instance);

        expect(get(askedToLeave)).toBeUndefined();
    });

    describe("the row that ends the session", () => {
        it("says the session ends and how to come back, with a button that says what it does, in the tone of danger", () => {
            const target = show({ title: "Log out", endsSession: true, danger: true });

            press(row(target) ?? undefined);

            expect(question(target)?.textContent).toContain(`${L}.logoutConsequence`);
            expect(question(target)?.textContent).not.toContain(`${L}.consequence`);
            expect(confirm(target)?.textContent?.trim()).toBe(`${L}.logoutConfirm`);
            expect(confirm(target)?.classList.contains("danger")).toBe(true);
            expect(row(target)?.classList.contains("danger")).toBe(true);
            expect(onconfirm).not.toHaveBeenCalled();
        });

        it("says it leaves the conversation as well when one is going on", () => {
            conversation.set(true);
            const target = show({ title: "Log out", endsSession: true });

            press(row(target) ?? undefined);

            expect(question(target)?.textContent).toContain(`${L}.logoutConsequenceInConversation`);
        });
    });
});
