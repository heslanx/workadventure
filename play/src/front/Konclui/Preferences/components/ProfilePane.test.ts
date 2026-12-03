// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import { get } from "svelte/store";
import { logout, nameIsEditable } from "../stores/generalSettings";
import { openCompanionEditor, openNameEditor, openWokaEditor } from "../stores/gameCommands";
import { closePreferences, openPreferences, preferencesStore } from "../stores/preferencesStore";
import ProfilePane from "./ProfilePane.svelte";

// Name and companion editing leave the office; avatar editing stays over the current room.

vi.mock("../../../../i18n/i18n-svelte", async () => {
    const { readable } = await import("svelte/store");
    const path = (keys: string[]): unknown =>
        new Proxy((values?: unknown) => keys.join(".") + (values === undefined ? "" : JSON.stringify(values)), {
            get: (_target, key) => (typeof key === "string" ? path([...keys, key]) : undefined),
        });
    return { LL: readable(path([])), locale: readable("en-US") };
});
vi.mock("../../../Enum/EnvironmentVariable", () => ({ ENABLE_OPENID: true }));
vi.mock("../../../Stores/MenuStore", async () => {
    const { writable } = await import("svelte/store");
    return {
        SubMenusInterface: { profile: "profile" },
        profileAvailable: writable(true),
        userIsConnected: writable(true),
    };
});
vi.mock("../../../Stores/StreamableCollectionStore", async () => {
    const { writable } = await import("svelte/store");
    return { isInActiveConversationStore: writable(false) };
});
vi.mock("../stores/generalSettings", () => ({
    logout: vi.fn(),
    nameIsEditable: vi.fn(() => true),
    openUpstreamMenu: vi.fn(),
}));
vi.mock("../stores/gameCommands", () => ({
    openNameEditor: vi.fn(),
    openWokaEditor: vi.fn(),
    openCompanionEditor: vi.fn(),
}));

const L = "konclui.preferences.leave";
const P = "konclui.preferences.profile";

describe("the profile section", () => {
    const target = document.createElement("div");
    let pane: ReturnType<typeof mount> | undefined;

    beforeEach(() => {
        document.body.append(target);
        openPreferences("profile");
    });

    afterEach(async () => {
        closePreferences();
        const mounted = pane;
        pane = undefined;
        if (mounted) await unmount(mounted);
        target.replaceChildren();
        vi.clearAllMocks();
    });

    function show(): void {
        pane = mount(ProfilePane, { target });
        flushSync();
    }

    /** The row of a setting, by its title. */
    function row(title: string): HTMLButtonElement {
        const found = [...target.querySelectorAll<HTMLButtonElement>(".k-pref-row")].find(
            (element) => element.querySelector("b")?.textContent === title,
        );
        if (!found) throw new Error(`no row ${title}`);
        return found;
    }
    const question = () => target.querySelector<HTMLElement>('[role="group"]');
    const buttons = () => [...(question()?.querySelectorAll("button") ?? [])];
    function press(element: HTMLElement | undefined): void {
        if (!element) throw new Error("nothing to press");
        element.focus();
        element.click();
        flushSync();
    }

    describe.each([
        ["name", `${P}.name`, openNameEditor, `${L}.reasonName`],
        ["companion", `${P}.companion`, openCompanionEditor, `${L}.reasonCompanion`],
    ])("the %s row", (_name, title, openEditor, reason) => {
        it("is a row that leaves the office, and does not leave on the first press", () => {
            show();

            expect(row(title).dataset.kind).toBe("leaves");
            press(row(title));

            expect(openEditor).not.toHaveBeenCalled();
            expect(get(preferencesStore).open).toBe(true);
            expect(question()?.textContent).toContain(`${L}.consequence{"reason":"${reason}"}`);
        });

        it("closes the dialog and opens the editor once the member confirms", () => {
            show();
            press(row(title));

            press(buttons()[1]);

            expect(openEditor).toHaveBeenCalledOnce();
            expect(get(preferencesStore).open).toBe(false);
        });

        it("stays in the dialog, with the focus on the row, when the member says so", () => {
            show();
            press(row(title));

            press(buttons()[0]);

            expect(openEditor).not.toHaveBeenCalled();
            expect(get(preferencesStore).open).toBe(true);
            expect(document.activeElement).toBe(row(title));
        });
    });

    it("opens the avatar editor over the room without asking to leave", () => {
        show();
        press(row(`${P}.avatar`));
        expect(openWokaEditor).toHaveBeenCalledOnce();
        expect(get(preferencesStore).open).toBe(false);
        expect(question()).toBeNull();
    });

    it("leaves the name row out when the account forces the name", () => {
        vi.mocked(nameIsEditable).mockReturnValueOnce(false);

        show();

        expect([...target.querySelectorAll(".k-pref-row b")].map((element) => element.textContent)).not.toContain(
            `${P}.name`,
        );
    });

    it("does not log out on the first press: it says the session ends and asks, in the tone of danger", () => {
        show();

        press(row(`${P}.logout`));

        expect(row(`${P}.logout`).dataset.kind).toBe("leaves");
        expect(logout).not.toHaveBeenCalled();
        expect(question()?.textContent).toContain(`${L}.logoutConsequence`);
        expect(buttons()[1]?.classList.contains("danger")).toBe(true);
    });

    it("logs out once the member confirms", () => {
        show();
        press(row(`${P}.logout`));

        press(buttons()[1]);

        expect(logout).toHaveBeenCalledOnce();
    });

    it("marks the account row as opening something outside the dialog, which closes it", () => {
        show();

        expect(row(`${P}.accountDetails`).dataset.kind).toBe("outside");
    });

    it("drops the question when the dialog closes, so that it does not come back with it", () => {
        show();
        press(row(`${P}.companion`));
        expect(question()).not.toBeNull();

        closePreferences();
        flushSync();

        expect(question()).toBeNull();
    });
});
