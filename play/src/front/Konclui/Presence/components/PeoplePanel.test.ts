// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import { get, type Writable } from "svelte/store";
import type { PersonRow as PersonRowData } from "../domain/peopleList";
import type { PeoplePanelState } from "../stores/peopleListStore";

vi.mock("../../../../i18n/i18n-svelte", async () => {
    const { readable } = await import("svelte/store");
    // Every key reads as its own path followed by its arguments, so a test finds a text by the key and the values it
    // was given. The words themselves are checked against the real locales in presenceTexts.test.ts.
    const path = (keys: string[]): unknown =>
        new Proxy((values?: unknown) => keys.join(".") + (values === undefined ? "" : JSON.stringify(values)), {
            get: (_target, key) => (typeof key === "string" ? path([...keys, key]) : undefined),
        });
    const LL = readable(path([]));
    return { LL, default: LL, locale: readable("en-US") };
});
vi.mock("../stores/peopleListStore", async () => {
    const { writable } = await import("svelte/store");
    return { peoplePanelStore: writable({}) };
});
vi.mock("../stores/worldRoster", async () => {
    const { writable } = await import("svelte/store");
    return { rosterListOpenStore: writable(false), chooseEveryone: vi.fn(), retryRoster: vi.fn() };
});
// The chat and the clipboard are upstream's; what the rows ask of them is what is checked here.
vi.mock("../stores/personActions", async () => {
    const { writable } = await import("svelte/store");
    return {
        chatEnabledStore: writable(true),
        openingChatIdsStore: writable(new Set<string>()),
        messagePerson: vi.fn(),
        copyPersonName: vi.fn(),
    };
});
vi.mock("../stores/officeLink", () => ({ copyOfficeLink: vi.fn() }));

import { chatInputFocusStore } from "../../../Stores/ChatStore";
import { peoplePanelStore } from "../stores/peopleListStore";
import {
    clearWalkNotice,
    goToPerson,
    installPresenceCommands,
    type PresenceCommands,
} from "../stores/presenceCommands";
import {
    clearSearchFocusRequest,
    peopleQueryStore,
    requestSearchFocus,
    searchFocusRequestStore,
    setPeopleQuery,
} from "../stores/peopleSearchStore";
import { chooseEveryone, retryRoster, rosterListOpenStore } from "../stores/worldRoster";
import { copyOfficeLink } from "../stores/officeLink";
import { chatEnabledStore, copyPersonName, messagePerson, openingChatIdsStore } from "../stores/personActions";
import PeoplePanel from "./PeoplePanel.svelte";

const panelStore = peoplePanelStore as unknown as Writable<PeoplePanelState>;
const listOpen = rosterListOpenStore;
const chatEnabled = chatEnabledStore as unknown as Writable<boolean>;
const openingChats = openingChatIdsStore as unknown as Writable<ReadonlySet<string>>;

const ROOM = "https://office.example/map";

const person = (id: number, name: string, extra: Partial<PersonRowData> = {}): PersonRowData => ({
    key: `${ROOM}_${id}`,
    uuid: `account-${id}`,
    playUri: ROOM,
    name,
    place: undefined,
    status: 1,
    elsewhere: false,
    roomName: undefined,
    chatId: `@person${id}:chat.example`,
    ...extra,
});

const baseState: PeoplePanelState = {
    phase: "ready",
    mode: "everyone",
    count: 3,
    me: { name: "Eu", place: { kind: "area", name: "Sala azul" }, status: 1 },
    rows: [],
    users: new Map(),
    cutOf: undefined,
    empty: undefined,
    canChooseEveryone: false,
    searching: false,
};

describe("PeoplePanel", () => {
    const target = document.createElement("div");
    let panel: ReturnType<typeof mount> | undefined;
    let collapse: Mock<() => void>;
    let walkTo: Mock<PresenceCommands["walkTo"]>;

    beforeEach(() => {
        collapse = vi.fn<() => void>();
        walkTo = vi.fn<PresenceCommands["walkTo"]>();
        installPresenceCommands({ walkTo });
        clearWalkNotice();
        setPeopleQuery("");
        clearSearchFocusRequest();
        listOpen.set(false);
        vi.mocked(chooseEveryone).mockClear();
        vi.mocked(retryRoster).mockClear();
        vi.mocked(messagePerson).mockClear();
        vi.mocked(copyPersonName).mockReset().mockResolvedValue(undefined);
        vi.mocked(copyOfficeLink).mockReset().mockResolvedValue(undefined);
        chatEnabled.set(true);
        openingChats.set(new Set());
    });

    afterEach(async () => {
        const mounted = panel;
        panel = undefined;
        if (mounted) await unmount(mounted);
        target.replaceChildren();
    });

    function show(state: Partial<PeoplePanelState> = {}) {
        panelStore.set({ ...baseState, ...state });
        document.body.append(target);
        panel = mount(PeoplePanel, { target, props: { onCollapse: collapse } });
        flushSync();
    }

    const rows = () => [...target.querySelectorAll<HTMLButtonElement>("[data-person-row]")];
    const rowNames = () => rows().map((row) => row.querySelector("b")?.textContent);
    const searchInput = () => {
        const input = target.querySelector<HTMLInputElement>('input[type="search"]');
        if (!input) throw new Error("no search field");
        return input;
    };
    const sectionButton = () => {
        const button = target.querySelector<HTMLButtonElement>("button.section");
        if (!button) throw new Error("no section button");
        return button;
    };
    const disclosure = () => {
        const element = target.querySelector<HTMLElement>(".k-disclosure");
        if (!element) throw new Error("no disclosure");
        return element;
    };
    const text = () => target.textContent ?? "";
    /** Opens the menu of the person on row `index`, the way a press does. */
    const openMenu = (index = 0) => {
        rows()[index].click();
        flushSync();
        const menu = target.querySelector<HTMLElement>("[data-person-menu]");
        if (!menu) throw new Error("the row did not open a menu");
        return menu;
    };
    const action = (id: string) => {
        const button = target.querySelector<HTMLButtonElement>(`[data-person-action="${id}"]`);
        if (!button) throw new Error(`no action ${id}`);
        return button;
    };
    const actionIds = () =>
        [...target.querySelectorAll<HTMLElement>("[data-person-action]")].map((button) => button.dataset.personAction);
    /** Asks to walk to the person on row `index`: the row's menu, then its first action. */
    const walkToRow = (index = 0) => {
        openMenu(index);
        action("go").click();
        flushSync();
    };
    /** What the scene reports of the last walk a row asked for. */
    const reportWalk = (outcome: Parameters<Parameters<PresenceCommands["walkTo"]>[1]>[0]) => {
        const report = walkTo.mock.calls.at(-1)?.[1];
        if (report === undefined) throw new Error("no walk was asked for");
        report(outcome);
        flushSync();
    };
    const press = (element: Element, key: string) => {
        const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
        element.dispatchEvent(event);
        flushSync();
        return event;
    };

    describe("the header", () => {
        it("titles the panel People, which is also its name, and collapses it with a labelled button", () => {
            show();

            const title = target.querySelector("header strong");
            expect(title?.textContent).toBe("konclui.people");
            expect(target.querySelector("section")?.getAttribute("aria-labelledby")).toBe(title?.id);
            const collapseButton = target.querySelector<HTMLButtonElement>("header button");
            expect(collapseButton?.getAttribute("aria-label")).toBe("konclui.collapsePanel");

            collapseButton?.click();
            expect(collapse).toHaveBeenCalledTimes(1);
        });

        it("says where the player is, when the map names the place", () => {
            show();

            expect(target.querySelector(".here")?.textContent).toBe("Sala azul");
        });

        it("says nothing about the place when the map names none", () => {
            show({ me: { name: "Eu", place: undefined, status: 1 } });

            expect(target.querySelector(".here")).toBeNull();
        });
    });

    describe("Online (N)", () => {
        it("reads the count of the world, not the number of rows it lists", () => {
            show({ count: 640, rows: [person(2, "Ana"), person(3, "Bia")] });

            expect(sectionButton().textContent).toContain('konclui.peopleList.online{"count":640}');
        });

        it("says Online with no number while the list loads and the count is not known yet", () => {
            show({ count: 0, phase: "loading" });

            expect(sectionButton().textContent?.trim()).toBe("konclui.peopleList.onlineUnknown");
        });

        it("says the count is unavailable when it did not come, never zero", () => {
            show({ count: 0, phase: "unavailable" });

            expect(sectionButton().textContent?.trim()).toBe("konclui.peopleList.onlineUnavailable");
            expect(sectionButton().textContent).not.toMatch(/\b0\b/);

            panelStore.set({ ...baseState, count: 0, phase: "ready" });
            flushSync();
            expect(sectionButton().textContent?.trim()).toBe("konclui.peopleList.onlineUnavailable");
        });

        it("collapses and expands the list, and says which with aria-expanded", () => {
            show({ rows: [person(2, "Ana")] });
            const list = target.querySelector<HTMLElement>("#konclui-people-list");
            expect(sectionButton().getAttribute("aria-controls")).toBe("konclui-people-list");
            expect(sectionButton().getAttribute("aria-expanded")).toBe("true");
            expect(disclosure().classList.contains("is-open")).toBe(true);

            sectionButton().click();
            flushSync();
            expect(sectionButton().getAttribute("aria-expanded")).toBe("false");
            expect(disclosure().classList.contains("is-open")).toBe(false);
            // What `aria-controls` names is still on the page, shut or open.
            expect(target.querySelector("#konclui-people-list")).toBe(list);

            sectionButton().click();
            flushSync();
            expect(disclosure().classList.contains("is-open")).toBe(true);
        });
    });

    describe("the Online section, as a disclosure", () => {
        // jsdom applies no stylesheet, so what the disclosure does with its row and its visibility is run by the browser
        // from konclui.css (pinned in tests/front/Style). What can be checked here is what the markup says: the state, the
        // rows, and which element turns.
        const chevron = () => sectionButton().querySelector(":scope > svg");

        it("starts open, and the list sits in the body of the disclosure", () => {
            show({ rows: [person(2, "Ana")] });

            expect(disclosure().classList.contains("is-open")).toBe(true);
            expect(disclosure().querySelector(":scope > .k-disclosure-body #konclui-people-list")).not.toBeNull();
            // The list is not hidden: shutting it is the disclosure's, so that it can be seen to shut.
            expect(target.querySelector<HTMLElement>("#konclui-people-list")?.hidden).toBe(false);
        });

        it("keeps its rows on the page while it is shut, the same ones when it opens again", () => {
            show({ rows: [person(2, "Ana"), person(3, "Bia")] });
            const before = rows();

            sectionButton().click();
            flushSync();
            expect(rows()).toEqual(before);
            expect(rowNames()).toEqual(["Ana", "Bia"]);

            sectionButton().click();
            flushSync();
            expect(rows()).toEqual(before);
        });

        it("follows the state in the same flush, as the final state needs under reduced motion", () => {
            show({ rows: [person(2, "Ana")] });

            sectionButton().click();
            // No wait, no timer, no event: the markup is at its final state when the click returns to the flush.
            flushSync();
            expect(disclosure().classList.contains("is-open")).toBe(false);
            expect(sectionButton().getAttribute("aria-expanded")).toBe("false");
        });

        it("turns its chevron on the theme's turn: the mark is the button's own child, with no turn of its own", () => {
            show({ rows: [person(2, "Ana")] });

            const mark = chevron();
            expect(mark?.classList.contains("k-turn")).toBe(true);
            // `.k-turn` turns a mark closed at -90 degrees upright while the parent button is `aria-expanded`: the way this
            // section's chevron always read, pointing right shut and down open.
            expect(mark?.getAttribute("class")).not.toContain("--k-turn-closed");
            expect(mark?.classList.contains("chevron")).toBe(false);
            expect(mark?.getAttribute("aria-hidden")).toBe("true");
        });
    });

    describe("the rows", () => {
        it("puts the player first, as a row that is not a button, and the others after", () => {
            show({ rows: [person(2, "Ana"), person(3, "Bia")] });

            const you = target.querySelector("[data-person-you]");
            expect(you?.textContent).toContain('konclui.peopleList.you{"name":"Eu"}');
            expect(you?.tagName).not.toBe("BUTTON");
            expect(rowNames()).toEqual(["Ana", "Bia"]);
            expect(you?.compareDocumentPosition(rows()[0]) ?? 0).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
        });

        it("names each row for who, where and how, with the office menu's name for the status", () => {
            show({ rows: [person(2, "Ana", { place: { kind: "area", name: "Sala 01" } })] });

            expect(rows()[0].getAttribute("aria-label")).toBe("Ana, Sala 01, konclui.menu.online");
        });

        it("names a status the office menu has no name for by upstream's name", () => {
            // 14 is idle, a status the menu does not offer: upstream names it.
            show({ rows: [person(2, "Ana", { status: 14 })] });

            expect(rows()[0].getAttribute("aria-label")).not.toContain("konclui.menu.");
            expect(rows()[0].getAttribute("aria-label")).toContain("actionbar.status.");
        });

        it("asks to walk to the person when Go to is chosen in the row's menu, and says it is looking for them, not going", () => {
            show({ rows: [person(2, "Ana")] });

            walkToRow();

            expect(walkTo).toHaveBeenCalledTimes(1);
            expect(walkTo).toHaveBeenCalledWith(
                expect.objectContaining({ uuid: "account-2", playUri: ROOM }),
                expect.any(Function),
            );
            // The words are on the panel for the eye; the live region that announces them is the shell's, not the panel's.
            const notice = target.querySelector("[data-walk-notice]");
            expect(notice?.textContent).toBe('konclui.peopleList.finding{"name":"Ana"}');
            expect(notice?.getAttribute("aria-hidden")).toBe("true");
            expect(target.querySelector('[role="status"][aria-live]')).toBeNull();
        });

        it("says it is going once the walk has started", () => {
            show({ rows: [person(2, "Ana")] });
            walkToRow();

            reportWalk("started");

            expect(target.querySelector("[data-walk-notice]")?.textContent).toBe(
                'konclui.peopleList.going{"name":"Ana"}',
            );
        });

        it.each([
            ["notFound", "goNotFound"],
            ["notStarted", "goNotStarted"],
        ] as const)("says what happened and what to do when the walk does not happen (%s)", (outcome, key) => {
            show({ rows: [person(2, "Ana")] });
            walkToRow();

            reportWalk(outcome);

            expect(target.querySelector("[data-walk-notice]")?.textContent).toBe(
                `konclui.peopleList.${key}{"name":"Ana"}`,
            );
        });

        it("does not show again, on the panel, a notice raised before it opened, and shows one raised while it is open", () => {
            // A phone closes the sheet as the walk starts, and the notice outlives the sheet for a few seconds.
            goToPerson({ uuid: "account-2", playUri: ROOM, name: "Ana" });
            show({ rows: [person(3, "Bia")] });

            expect(target.querySelector("[data-walk-notice]")).toBeNull();

            walkToRow();

            expect(target.querySelector("[data-walk-notice]")?.textContent).toBe(
                'konclui.peopleList.finding{"name":"Bia"}',
            );
        });

        it("tells the shell a walk started, once per walk and only once it has, so that a phone can close the sheet", () => {
            const onWalk = vi.fn<() => void>();
            panelStore.set({ ...baseState, rows: [person(2, "Ana")] });
            document.body.append(target);
            panel = mount(PeoplePanel, { target, props: { onCollapse: collapse, onWalk } });
            flushSync();

            walkToRow();

            expect(walkTo).toHaveBeenCalledTimes(1);
            // Asked for is not started: the sheet stays while nothing is known.
            expect(onWalk).not.toHaveBeenCalled();

            reportWalk("started");

            expect(onWalk).toHaveBeenCalledTimes(1);
        });

        it("does not tell the shell of a walk that did not start, so the reason stays on a sheet that stays open", () => {
            const onWalk = vi.fn<() => void>();
            panelStore.set({ ...baseState, rows: [person(2, "Ana")] });
            document.body.append(target);
            panel = mount(PeoplePanel, { target, props: { onCollapse: collapse, onWalk } });
            flushSync();

            walkToRow();
            reportWalk("notFound");

            expect(onWalk).not.toHaveBeenCalled();
        });

        it("does not tell the shell of a walk when the person is in another room and nothing starts", () => {
            const onWalk = vi.fn<() => void>();
            panelStore.set({ ...baseState, rows: [person(2, "Bia", { elsewhere: true })] });
            document.body.append(target);
            panel = mount(PeoplePanel, { target, props: { onCollapse: collapse, onWalk } });
            flushSync();

            openMenu();
            action("go").click();
            flushSync();

            expect(walkTo).not.toHaveBeenCalled();
            expect(onWalk).not.toHaveBeenCalled();
        });

        it("has no button that cannot act: only the collapse, the section, the rows and a choice of everyone", () => {
            show({ rows: [person(2, "Ana")], mode: "nearby", canChooseEveryone: true });

            // The rows carry a marker, the collapse button is the one with a label of its own, the others have a class.
            const buttons = [...target.querySelectorAll("button")].map((button) =>
                button.hasAttribute("data-person-row")
                    ? "person"
                    : (button.getAttribute("aria-label") ?? button.className.split(" ")[0]),
            );

            expect(buttons).toEqual(["konclui.collapsePanel", "section", "person", "everyone"]);
            expect(text()).not.toMatch(/map/i);
        });
    });

    describe("a person's menu", () => {
        // The owner's door rule: a person opens a small menu of the actions that really work, most likely first, in the same
        // order for everyone. The row says so at rest, without a hover, and is a button for a keyboard and a finger alike.
        const sourceOf = (file: string) => readFileSync(join(dirname(fileURLToPath(import.meta.url)), file), "utf8");
        const rowSource = sourceOf("PersonRow.svelte");
        const rowStyle = rowSource.slice(rowSource.indexOf("<style>")).replace(/\/\*[\s\S]*?\*\//g, "");

        it("says at rest that the row opens something: a menu button with a chevron, and no word that waits for a hover", () => {
            show({ rows: [person(2, "Ana")] });
            const row = rows()[0];

            expect(row.tagName).toBe("BUTTON");
            expect(row.getAttribute("aria-haspopup")).toBe("menu");
            expect(row.getAttribute("aria-expanded")).toBe("false");
            // The chevron is a mark of the row, hidden from assistive technology, and it does not turn: rows stay still.
            expect(row.querySelector("svg.more")).not.toBeNull();
            expect(row.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
            expect(row.querySelector(".k-turn")).toBeNull();
            // Nothing of the row is hidden until it is hovered.
            expect(rowStyle).not.toMatch(/opacity:\s*0\b/);
        });

        it("opens the actions in one order, and says it with aria-expanded and the menu's own name", () => {
            show({ rows: [person(2, "Ana")] });
            const row = rows()[0];

            const menu = openMenu();

            expect(actionIds()).toEqual(["go", "message", "copyName"]);
            expect(row.getAttribute("aria-expanded")).toBe("true");
            expect(row.getAttribute("aria-controls")).toBe(menu.parentElement?.id);
            expect(menu.querySelector('[role="menu"]')?.getAttribute("aria-labelledby")).toBe(row.id);
            for (const button of menu.querySelectorAll('[role="menuitem"]')) {
                expect(button.textContent?.trim()).not.toBe("");
            }
        });

        it("keeps the same order for a person in another room and for one with no chat account", () => {
            show({ rows: [person(2, "Bia", { elsewhere: true, chatId: undefined })] });

            openMenu();

            expect(actionIds()).toEqual(["go", "message", "copyName"]);
        });

        it("closes the menu when the row is pressed again, and keeps one menu open at a time", () => {
            show({ rows: [person(2, "Ana"), person(3, "Bia")] });

            openMenu(0);
            expect(target.querySelectorAll("[data-person-menu]")).toHaveLength(1);

            rows()[1].click();
            flushSync();
            expect(target.querySelectorAll("[data-person-menu]")).toHaveLength(1);
            expect(rows()[0].getAttribute("aria-expanded")).toBe("false");
            expect(rows()[1].getAttribute("aria-expanded")).toBe("true");

            rows()[1].click();
            flushSync();
            expect(target.querySelector("[data-person-menu]")).toBeNull();
        });

        it("puts the focus on the first action that can act when it opens", () => {
            show({ rows: [person(2, "Ana")] });
            openMenu();

            expect(document.activeElement).toBe(action("go"));
        });

        it("puts the focus on Send message, not on a Go to that cannot act, for a person in another room", () => {
            show({ rows: [person(2, "Bia", { elsewhere: true })] });
            openMenu();

            expect(document.activeElement).toBe(action("message"));
        });

        it("walks to the person, closes the menu and gives the focus back to the row", () => {
            show({ rows: [person(2, "Ana")] });

            walkToRow();

            expect(walkTo).toHaveBeenCalledTimes(1);
            expect(target.querySelector("[data-person-menu]")).toBeNull();
            expect(document.activeElement).toBe(rows()[0]);
        });

        it("keeps Go to of a person in another room in its place, focusable, with the reason and the way out under it", () => {
            show({ rows: [person(2, "Bia", { elsewhere: true, roomName: "Sala de reunião" })] });
            openMenu();
            const go = action("go");

            expect(go.getAttribute("aria-disabled")).toBe("true");
            expect(go.hasAttribute("disabled")).toBe(false);
            const reason = target.querySelector(`#${go.getAttribute("aria-describedby")}`);
            expect(reason?.textContent).toBe('konclui.peopleList.goElsewhere{"name":"Bia","room":"Sala de reunião"}');
            // The way out is in the same menu: she can be written to, and her name copied.
            expect(action("message").getAttribute("aria-disabled")).toBeNull();
            expect(action("copyName").getAttribute("aria-disabled")).toBeNull();

            go.focus();
            expect(document.activeElement).toBe(go);
            go.click();
            flushSync();
            expect(walkTo).not.toHaveBeenCalled();
            expect(target.querySelector("[data-person-menu]")).not.toBeNull();
        });

        it("says only that it is another room when the room has no name", () => {
            show({ rows: [person(2, "Bia", { elsewhere: true, roomName: undefined })] });
            openMenu();

            const reason = target.querySelector(`#${action("go").getAttribute("aria-describedby")}`);
            expect(reason?.textContent).toBe('konclui.peopleList.goElsewhereNoRoom{"name":"Bia"}');
        });

        it("says where a person of another room is on the row itself: the room, not only that it is another", () => {
            show({ rows: [person(2, "Bia", { elsewhere: true, roomName: "Sala de reunião" })] });

            expect(rows()[0].getAttribute("aria-label")).toBe(
                "Bia, konclui.peopleList.elsewhere, Sala de reunião, konclui.menu.online",
            );
            expect(rows()[0].textContent).toContain("konclui.peopleList.elsewhere");
        });

        it("opens the direct conversation with Send message, and closes the menu", () => {
            show({ rows: [person(2, "Ana", { chatId: "@ana:chat.example" })] });
            openMenu();

            action("message").click();
            flushSync();

            expect(messagePerson).toHaveBeenCalledWith({ chatId: "@ana:chat.example", name: "Ana" });
            expect(target.querySelector("[data-person-menu]")).toBeNull();
        });

        it("says why a person with no chat account cannot be written to, and does nothing when pressed", () => {
            show({ rows: [person(2, "Ana", { chatId: undefined })] });
            openMenu();
            const message = action("message");

            expect(message.getAttribute("aria-disabled")).toBe("true");
            expect(target.querySelector(`#${message.getAttribute("aria-describedby")}`)?.textContent).toBe(
                'konclui.peopleList.messageNoAccount{"name":"Ana"}',
            );
            message.click();
            flushSync();
            expect(messagePerson).not.toHaveBeenCalled();
        });

        it("offers no message at all in a room without a chat", () => {
            chatEnabled.set(false);
            show({ rows: [person(2, "Ana")] });
            openMenu();

            expect(actionIds()).toEqual(["go", "copyName"]);
        });

        it("says the conversation is being opened, and does not open it twice", () => {
            openingChats.set(new Set(["@person2:chat.example"]));
            show({ rows: [person(2, "Ana")] });
            openMenu();
            const message = action("message");

            expect(message.textContent).toContain("chat.userList.openingDirectChat");
            expect(message.getAttribute("aria-disabled")).toBe("true");
            expect(message.getAttribute("aria-busy")).toBe("true");
            message.click();
            expect(messagePerson).not.toHaveBeenCalled();
        });

        it("copies the name, keeps the menu open and says it was copied in a live region", async () => {
            show({ rows: [person(2, "Ana Ribeiro")] });
            openMenu();

            action("copyName").click();
            await vi.waitFor(() => {
                flushSync();
                expect(target.querySelector("[data-person-feedback]")?.textContent?.trim()).toBe(
                    "konclui.peopleList.nameCopied",
                );
            });

            expect(copyPersonName).toHaveBeenCalledWith("Ana Ribeiro");
            expect(target.querySelector("[data-person-feedback]")?.getAttribute("role")).toBe("status");
            expect(target.querySelector("[data-person-menu]")).not.toBeNull();
        });

        it("says the name could not be copied, and what to do, and reports the error", async () => {
            const report = vi.spyOn(console, "error").mockImplementation(() => undefined);
            vi.mocked(copyPersonName).mockRejectedValue(new Error("denied"));
            show({ rows: [person(2, "Ana Ribeiro")] });
            openMenu();

            action("copyName").click();
            await vi.waitFor(() => {
                flushSync();
                expect(target.querySelector("[data-person-feedback]")?.textContent?.trim()).toBe(
                    'konclui.peopleList.nameCopyFailed{"name":"Ana Ribeiro"}',
                );
            });
            expect(report).toHaveBeenCalled();
            report.mockRestore();
        });

        it("closes only the menu with Escape, gives the focus back to the row and keeps the key from the shell", () => {
            show({ rows: [person(2, "Ana")] });
            openMenu();
            const reachedWindow = vi.fn();
            window.addEventListener("keydown", reachedWindow);

            const event = press(action("go"), "Escape");

            expect(event.defaultPrevented).toBe(true);
            expect(reachedWindow).not.toHaveBeenCalled();
            expect(target.querySelector("[data-person-menu]")).toBeNull();
            expect(document.activeElement).toBe(rows()[0]);
            window.removeEventListener("keydown", reachedWindow);
        });

        it("moves along the actions with the arrows, Home and End, and does not move along the rows", () => {
            show({ rows: [person(2, "Ana"), person(3, "Bia")] });
            openMenu(0);

            press(action("go"), "ArrowDown");
            expect(document.activeElement).toBe(action("message"));
            press(action("message"), "End");
            expect(document.activeElement).toBe(action("copyName"));
            press(action("copyName"), "ArrowDown");
            expect(document.activeElement).toBe(action("copyName"));
            press(action("copyName"), "ArrowUp");
            expect(document.activeElement).toBe(action("message"));
            press(action("message"), "Home");
            expect(document.activeElement).toBe(action("go"));
            expect(rows()[1]).not.toBe(document.activeElement);
        });

        it("opens the first person's menu with Enter in the search, with the focus on its first action", () => {
            show({ rows: [person(2, "Ana"), person(3, "Anabela")] });
            setPeopleQuery("ana");
            flushSync();
            searchInput().focus();

            const event = press(searchInput(), "Enter");

            expect(event.defaultPrevented).toBe(true);
            expect(rows()[0].getAttribute("aria-expanded")).toBe("true");
            expect(rows()[1].getAttribute("aria-expanded")).toBe("false");
            expect(document.activeElement).toBe(action("go"));
        });

        it("does nothing with Enter in the search when nothing was typed, or when no one matches", () => {
            show({ rows: [person(2, "Ana")] });
            searchInput().focus();

            press(searchInput(), "Enter");
            expect(target.querySelector("[data-person-menu]")).toBeNull();

            setPeopleQuery("zzz");
            panelStore.set({ ...baseState, rows: [], empty: "noMatch", searching: true });
            flushSync();
            const event = press(searchInput(), "Enter");
            expect(event.defaultPrevented).toBe(false);
            expect(target.querySelector("[data-person-menu]")).toBeNull();
        });

        it("forgets the open menu when its person leaves the list", () => {
            show({ rows: [person(2, "Ana"), person(3, "Bia")] });
            openMenu(0);

            panelStore.set({ ...baseState, rows: [person(3, "Bia")] });
            flushSync();
            panelStore.set({ ...baseState, rows: [person(2, "Ana"), person(3, "Bia")] });
            flushSync();

            expect(target.querySelector("[data-person-menu]")).toBeNull();
        });

        it("gives the menu's actions the shared 44 px row and its visible focus, and never turns the ring off", () => {
            show({ rows: [person(2, "Ana")] });
            openMenu();

            // `.k-menu-row` is 44 px tall, `cursor: pointer`, and rings its focus (konclui.css, pinned in tests/front/Style).
            for (const button of target.querySelectorAll('[role="menuitem"]')) {
                expect(button.classList.contains("k-menu-row")).toBe(true);
            }
            expect(sourceOf("PersonMenu.svelte")).not.toMatch(/outline:\s*none/);
        });
    });

    describe("the states of the list", () => {
        it("offers a way on when the office is empty: the link, copied as the office menu copies it", async () => {
            show({ mode: "everyone", empty: "alone" });

            expect(target.querySelector(".empty")?.textContent).toBe("konclui.peopleList.nobodyElse");
            expect(target.querySelector(".hint")?.textContent).toBe("konclui.peopleList.inviteHint");
            const share = target.querySelector<HTMLButtonElement>('[data-testid="people-share-link"]');
            if (!share) throw new Error("no share button");
            expect(share.textContent?.trim()).toBe("konclui.menu.shareLink");

            share.click();
            await vi.waitFor(() => {
                flushSync();
                expect(target.querySelector("[data-link-note]")?.textContent?.trim()).toBe("konclui.menu.linkCopied");
            });
            expect(copyOfficeLink).toHaveBeenCalledTimes(1);
            expect(target.querySelector("[data-link-note]")?.getAttribute("role")).toBe("status");
        });

        it("says the link could not be copied, and where to copy it from, and reports the error", async () => {
            const report = vi.spyOn(console, "error").mockImplementation(() => undefined);
            vi.mocked(copyOfficeLink).mockRejectedValue(new Error("denied"));
            show({ mode: "everyone", empty: "alone" });

            target.querySelector<HTMLButtonElement>('[data-testid="people-share-link"]')?.click();
            await vi.waitFor(() => {
                flushSync();
                expect(target.querySelector("[data-link-note]")?.textContent?.trim()).toBe(
                    "konclui.menu.linkCopyFailed",
                );
            });
            expect(report).toHaveBeenCalled();
            report.mockRestore();
        });

        it("offers no link where someone else is in the office", () => {
            show({ rows: [person(2, "Ana")] });

            expect(target.querySelector('[data-testid="people-share-link"]')).toBeNull();
        });

        it.each(["noMatch", "nobodyNearbyMatches"] as const)(
            "says nobody matched (%s) and offers to clear the search, which empties it and puts the focus in the field",
            (empty) => {
                setPeopleQuery("zzz");
                show({ empty, searching: true });
                const clear = target.querySelector<HTMLButtonElement>('[data-testid="people-clear-search"]');
                if (!clear) throw new Error("no clear button");

                expect(clear.textContent?.trim()).toBe("konclui.peopleList.clearSearch");
                expect(target.querySelector(".empty")?.getAttribute("role")).toBe("status");
                clear.click();
                flushSync();

                expect(get(peopleQueryStore)).toBe("");
                expect(document.activeElement).toBe(searchInput());
            },
        );

        it("offers no clearing where nothing was searched for", () => {
            show({ empty: "nobodyNearby" });

            expect(target.querySelector('[data-testid="people-clear-search"]')).toBeNull();
        });

        it("takes no height for the walk notice while it has nothing to say: the line is in the page only while it speaks", () => {
            show({ rows: [person(2, "Ana")] });
            const line = () => target.querySelector<HTMLElement>("[data-walk-notice]");

            // Nothing is reserved at the foot of the panel: no empty line, no margin.
            expect(line()).toBeNull();

            walkToRow();
            expect(line()?.textContent).toBe('konclui.peopleList.finding{"name":"Ana"}');

            clearWalkNotice();
            flushSync();
            expect(line()).toBeNull();
        });
    });

    describe("touch targets", () => {
        // jsdom applies no stylesheet, so the rule is read from the component's source.
        const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "PeoplePanel.svelte"), "utf8");
        const style = source.slice(source.indexOf("<style>")).replace(/\/\*[\s\S]*?\*\//g, "");

        it("makes every control of the panel 44 px tall on a phone and wherever the pointer is coarse", () => {
            const start = style.indexOf("@media (max-width: 767px), (pointer: coarse) {");
            expect(start).toBeGreaterThan(-1);
            const block = style.slice(start, style.indexOf("\n    }\n", start) + 7);

            for (const selector of ["header button", ".section", ".search", ".retry", ".action"]) {
                expect(block).toContain(selector);
            }
            expect(block.match(/44px/g)?.length).toBeGreaterThanOrEqual(5);
        });
    });

    describe("the search field's focus ring", () => {
        // jsdom applies no stylesheet, so the rule is read from the component's source. The global field style rings a
        // focused input with a box-shadow (blue, off-palette); the label's mint border is the one ring the field has.
        const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "PeoplePanel.svelte"), "utf8");
        const style = source.slice(source.indexOf("<style>")).replace(/\/\*[\s\S]*?\*\//g, "");
        const bodyOf = (selector: string) => {
            const start = style.indexOf(`${selector} {`);
            return start < 0 ? undefined : style.slice(start, style.indexOf("}", start));
        };

        it("takes no ring of its own from the input: no outline and no box-shadow", () => {
            const input = bodyOf(".search input");

            expect(input).toMatch(/outline:\s*none;/);
            expect(input).toMatch(/box-shadow:\s*none;/);
        });

        it("leaves the one ring to the label's border, in the accent", () => {
            expect(bodyOf(".search:focus-within")).toMatch(/border-color:\s*var\(--k-accent\);/);
        });
    });

    describe("the empty states", () => {
        it.each([
            ["alone", "konclui.peopleList.nobodyElse"],
            ["noMatch", "konclui.peopleList.nobodyMatches"],
            ["nobodyNearby", "konclui.peopleList.nobodyNearby"],
            ["nobodyNearbyMatches", "konclui.peopleList.nobodyNearbyMatches"],
        ] as const)("says %s in its own words", (empty, words) => {
            show({ empty });

            expect(target.querySelector(".empty")?.textContent).toBe(words);
        });

        it("keeps the entry for everyone beside the words of a search that reached only the people near", () => {
            show({ mode: "nearby", empty: "nobodyNearbyMatches", canChooseEveryone: true, searching: true });

            expect(target.querySelector(".empty")?.textContent).toBe("konclui.peopleList.nobodyNearbyMatches");
            expect(target.querySelector("button.everyone")).not.toBeNull();
        });

        it("says nothing while there are rows", () => {
            show({ rows: [person(2, "Ana")] });

            expect(target.querySelector(".empty")).toBeNull();
        });

        it("says the list is on its way, not that nobody is there, while it loads", () => {
            show({ phase: "loading", empty: undefined });

            expect(target.querySelector(".notice")?.textContent).toBe("konclui.peopleList.loading");
            expect(target.querySelectorAll('[data-testid="people-loading"] .k-skeleton').length).toBeGreaterThanOrEqual(
                4,
            );
            expect(target.querySelector(".empty")).toBeNull();
        });

        it("says the list could not be loaded", () => {
            show({ phase: "unavailable" });

            expect(
                target.querySelector('[data-testid="people-unavailable-state"]')?.classList.contains("k-empty"),
            ).toBe(true);
            expect(target.querySelector(".notice")?.textContent).toBe("konclui.peopleList.unavailable");
        });

        it("offers to load the list again where it failed, and moves the focus to the list that says what comes next", () => {
            show({ phase: "unavailable" });
            const retry = target.querySelector<HTMLButtonElement>('[data-testid="people-retry"]');
            if (!retry) throw new Error("no retry button");

            expect(retry.textContent?.trim()).toBe("konclui.peopleList.retry");
            expect(retry.hasAttribute("disabled")).toBe(false);
            retry.focus();
            retry.click();
            flushSync();

            expect(retryRoster).toHaveBeenCalledTimes(1);
            expect(document.activeElement).toBe(target.querySelector("#konclui-people-list"));

            // The roster loads again: the notice says so, and the button is gone until it fails again.
            panelStore.set({ ...baseState, phase: "loading" });
            flushSync();
            expect(target.querySelector(".notice")?.textContent).toBe("konclui.peopleList.loading");
            expect(target.querySelector('[data-testid="people-retry"]')).toBeNull();

            panelStore.set({ ...baseState, phase: "unavailable" });
            flushSync();
            expect(target.querySelector(".notice")?.textContent).toBe("konclui.peopleList.unavailable");
            expect(target.querySelector('[data-testid="people-retry"]')).not.toBeNull();
        });

        it("offers no retry while the list loads or is there", () => {
            show({ phase: "loading" });

            expect(target.querySelector('[data-testid="people-retry"]')).toBeNull();
        });
    });

    describe("near you and everyone", () => {
        it("titles the list Near you, and offers everyone as an explicit entry, in a big world", () => {
            show({ mode: "nearby", canChooseEveryone: true, rows: [person(2, "Ana")] });

            expect(target.querySelector(".title")?.textContent).toBe("konclui.peopleList.nearYou");
            const everyone = target.querySelector<HTMLButtonElement>("button.everyone");
            expect(everyone?.textContent).toContain("konclui.peopleList.showEveryone");
            expect(everyone?.textContent).toContain('konclui.peopleList.showEveryoneHint{"limit":200}');
        });

        it("asks for everyone when that entry is pressed", () => {
            show({ mode: "nearby", canChooseEveryone: true });

            target.querySelector<HTMLButtonElement>("button.everyone")?.click();

            expect(chooseEveryone).toHaveBeenCalledTimes(1);
        });

        it("keeps the focus in the panel when the entry that was pressed leaves the list", () => {
            // What asking for everyone does to the panel: the entry is gone and the list loads.
            vi.mocked(chooseEveryone).mockImplementationOnce(() => {
                panelStore.update((state) => ({
                    ...state,
                    mode: "everyone",
                    phase: "loading",
                    canChooseEveryone: false,
                    empty: undefined,
                }));
            });
            show({ mode: "nearby", canChooseEveryone: true, rows: [person(2, "Ana")] });
            const entry = target.querySelector<HTMLButtonElement>("button.everyone");
            if (!entry) throw new Error("no entry for everyone");
            entry.focus();
            expect(document.activeElement).toBe(entry);

            entry.click();
            flushSync();

            expect(target.querySelector("button.everyone")).toBeNull();
            expect(document.activeElement).not.toBe(document.body);
            expect(target.contains(document.activeElement)).toBe(true);
            expect(target.querySelector(".notice")?.textContent).toBe("konclui.peopleList.loading");
        });

        it("offers nothing to choose when the world is small, or everyone is already listed", () => {
            show({ mode: "everyone", canChooseEveryone: false });

            expect(target.querySelector("button.everyone")).toBeNull();
            expect(target.querySelector(".title")).toBeNull();
        });

        it("says it shows the first 200 of the world's count when the window cut the list", () => {
            show({
                rows: Array.from({ length: 200 }, (_, index) => person(index + 2, `P${index}`)),
                cutOf: 640,
                count: 900,
            });

            expect(target.querySelector(".cut")?.textContent).toBe(
                'konclui.peopleList.showingFirst{"shown":200,"total":900}',
            );
        });

        it("says it shows the first 200 of the matches of a search, which is not the world's count", () => {
            show({
                rows: Array.from({ length: 200 }, (_, index) => person(index + 2, `P${index}`)),
                cutOf: 250,
                count: 900,
                searching: true,
            });

            expect(target.querySelector(".cut")?.textContent).toBe(
                'konclui.peopleList.showingFirst{"shown":200,"total":250}',
            );
        });
    });

    describe("the search", () => {
        it("keeps what is typed in the search store", () => {
            show();
            const input = searchInput();

            input.value = "joão";
            input.dispatchEvent(new Event("input", { bubbles: true }));
            flushSync();

            expect(get(peopleQueryStore)).toBe("joão");
        });

        it("shows the shortcut as a keycap, hidden from assistive technology", () => {
            show();

            const keycap = target.querySelector("kbd");
            expect(keycap?.textContent).toMatch(/^(⌘K|Ctrl K)$/);
            expect(keycap?.getAttribute("aria-hidden")).toBe("true");
        });

        it("clears what was typed with Escape and keeps the panel open: the key goes no further", () => {
            show();
            setPeopleQuery("ana");
            flushSync();
            const reachedWindow = vi.fn();
            window.addEventListener("keydown", reachedWindow);

            const event = press(searchInput(), "Escape");

            expect(get(peopleQueryStore)).toBe("");
            expect(event.defaultPrevented).toBe(true);
            expect(reachedWindow).not.toHaveBeenCalled();
            window.removeEventListener("keydown", reachedWindow);
        });

        it("lets Escape go on to the shell, which closes the panel, once there is nothing to clear", () => {
            show();
            const reachedWindow = vi.fn();
            window.addEventListener("keydown", reachedWindow);

            const event = press(searchInput(), "Escape");

            expect(event.defaultPrevented).toBe(false);
            expect(reachedWindow).toHaveBeenCalledTimes(1);
            window.removeEventListener("keydown", reachedWindow);
        });

        it("stops the game's keys while the field has the focus, and gives them back when it loses it", () => {
            show();
            const input = searchInput();

            input.focus();
            expect(get(chatInputFocusStore)).toBe(true);

            input.blur();
            expect(get(chatInputFocusStore)).toBe(false);
        });

        it("takes the focus and selects its text when something asked for it, and the request is spent", () => {
            show();
            const input = searchInput();
            input.value = "ana";

            requestSearchFocus();
            flushSync();

            expect(document.activeElement).toBe(input);
            expect(input.selectionStart).toBe(0);
            expect(input.selectionEnd).toBe(3);
            expect(get(searchFocusRequestStore)).toBe(false);
        });

        it("takes the focus as soon as it is drawn, when the panel was opened for the request", () => {
            requestSearchFocus();

            show();

            expect(document.activeElement).toBe(searchInput());
        });
    });

    describe("the keyboard in the list", () => {
        it("goes from the search field to the first row with the down arrow", () => {
            show({ rows: [person(2, "Ana"), person(3, "Bia")] });
            searchInput().focus();

            press(searchInput(), "ArrowDown");

            expect(document.activeElement).toBe(rows()[0]);
        });

        it("keeps the down arrow in the field when the list has no row", () => {
            show({ rows: [] });
            searchInput().focus();

            const event = press(searchInput(), "ArrowDown");

            expect(event.defaultPrevented).toBe(false);
            expect(document.activeElement).toBe(searchInput());
        });

        it("moves the focus along the rows with the arrows, Home and End", () => {
            show({ rows: [person(2, "Ana"), person(3, "Bia"), person(4, "Caio")] });
            const [ana, bia, caio] = rows();

            ana.focus();
            press(ana, "ArrowDown");
            expect(document.activeElement).toBe(bia);

            press(bia, "End");
            expect(document.activeElement).toBe(caio);

            press(caio, "ArrowDown");
            expect(document.activeElement).toBe(caio);

            press(caio, "ArrowUp");
            expect(document.activeElement).toBe(bia);

            press(bia, "Home");
            expect(document.activeElement).toBe(ana);
        });
    });

    describe("while it is on screen", () => {
        it("tells the world roster the list is open, and that it is not once the panel is gone", async () => {
            expect(get(listOpen)).toBe(false);

            show();
            expect(get(listOpen)).toBe(true);

            const mounted = panel;
            panel = undefined;
            if (mounted) await unmount(mounted);
            expect(get(listOpen)).toBe(false);
        });

        it("forgets what was typed, asked and said once it is gone, and gives the game its keys back", async () => {
            show();
            setPeopleQuery("ana");
            chatInputFocusStore.set(true);
            requestSearchFocus();

            const mounted = panel;
            panel = undefined;
            if (mounted) await unmount(mounted);

            expect(get(peopleQueryStore)).toBe("");
            expect(get(searchFocusRequestStore)).toBe(false);
            expect(get(chatInputFocusStore)).toBe(false);
        });
    });
});
