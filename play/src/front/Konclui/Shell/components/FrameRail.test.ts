// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRawSnippet, flushSync, mount, unmount } from "svelte";
import type { Writable } from "svelte/store";
import type { Room } from "../../../Connection/Room";

// The rail of the shell: every button has a name that can be seen, the chat button counts the unread messages, and the
// People button counts the people online.
// The shell with its real side panel, people panel and stores. What reaches the scene, the chat and the rest of the
// page is replaced: the game manager and the chat sidebar, the office menu and the two chips over the map.
const managed = vi.hoisted((): { room: Room | undefined } => ({ room: undefined }));

vi.mock("../../../Phaser/Game/GameManager", async () => {
    const { readable } = await import("svelte/store");
    return {
        // No chat connection: the rail's chat button reads the unread count from it, and counts nothing.
        gameManager: { getCurrentGameScene: () => ({ room: managed.room }), chatConnectionStore: readable(undefined) },
    };
});
vi.mock("../../../Phaser/Game/GameScene", () => ({}));
vi.mock("../../../Chat/Connection/Matrix/getMatrixSecurity", () => ({ getMatrixSecurity: vi.fn() }));
vi.mock("../../../Stores/PwaInstallStore", async () => {
    const { writable } = await import("svelte/store");
    return { pwaInstallSceneVisibleStore: writable(false) };
});
vi.mock("../../../Stores/ErrorScreenStore", async () => {
    const { writable } = await import("svelte/store");
    return { errorScreenStore: writable(undefined) };
});
vi.mock("../stores/chatUnreadStore", async () => {
    const { writable } = await import("svelte/store");
    return { chatUnreadStore: writable(0) };
});
// What the phone's pill reads, and the rail's People button as well: the tests say what the world holds.
vi.mock("../../Presence/stores/peoplePillStore", async () => {
    const { writable } = await import("svelte/store");
    return { peoplePillStore: writable({ summary: { kind: "unknown" }, nearest: [] }) };
});
vi.mock("../../../Chat/ChatSidebar.svelte", () => ({ default: () => undefined }));
vi.mock("../../OfficeMenu/components/OfficeMenu.svelte", () => ({ default: () => undefined }));
vi.mock("../../Presence/components/PeoplePill.svelte", () => ({ default: () => undefined }));
vi.mock("../../Presence/components/PlaceChip.svelte", () => ({ default: () => undefined }));
vi.mock("../../../../i18n/i18n-svelte", async () => {
    const { readable } = await import("svelte/store");
    const path = (keys: string[]): unknown =>
        new Proxy((values?: unknown) => keys.join(".") + (values === undefined ? "" : JSON.stringify(values)), {
            get: (_target, key) => (typeof key === "string" ? path([...keys, key]) : undefined),
        });
    const LL = readable(path([]));
    return { LL, default: LL, locale: readable("en-US") };
});

import { currentRoomStore } from "../../../Stores/CurrentRoomStore";
import { gameSceneIsLoadedStore } from "../../../Stores/GameSceneStore";
import { loaderVisibleStore } from "../../../Stores/LoaderStore";
import { loginSceneVisibleStore } from "../../../Stores/LoginSceneStore";
import { selectCharacterSceneVisibleStore } from "../../../Stores/SelectCharacterStore";
import { selectCompanionSceneVisibleStore } from "../../../Stores/SelectCompanionStore";
import { enableCameraSceneVisibilityStore } from "../../../Stores/MediaStore";
import { pwaInstallSceneVisibleStore } from "../../../Stores/PwaInstallStore";
import { errorStore } from "../../../Stores/ErrorStore";
import { errorScreenStore } from "../../../Stores/ErrorScreenStore";
import { mapDeletedPromptStore } from "../../../Stores/MapDeletedPromptStore";
import { chatVisibilityStore } from "../../../Stores/ChatStore";
import { navChat } from "../../../Chat/Stores/ChatStore";
import { closePreferences } from "../../Preferences/stores/preferencesStore";
import { peoplePillStore } from "../../Presence/stores/peoplePillStore";
import { closeSidePanel } from "../stores/sidePanelStore";
import { chatUnreadStore } from "../stores/chatUnreadStore";
import { PANEL_WIDTH_MIN, type PeopleSummary } from "../domain/sidePanel";
import { coWebsites } from "../../../Stores/CoWebsiteStore";
import type { CoWebsite } from "../../../WebRtc/CoWebsite/CoWebsite";
import Frame from "./Frame.svelte";

const errorScreen = errorScreenStore as unknown as Writable<object | undefined>;

class NoResizeObserver {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
}
vi.stubGlobal("ResizeObserver", NoResizeObserver);

function office(hasPeopleList: boolean): Room {
    return {
        id: "office",
        metadata: undefined,
        isChatOnlineListEnabled: hasPeopleList,
        isChatDisconnectedListEnabled: false,
    } as unknown as Room;
}

const unread = chatUnreadStore as unknown as Writable<number>;
const pill = peoplePillStore as unknown as Writable<{ summary: PeopleSummary; nearest: readonly never[] }>;

describe("the shell's rail", () => {
    const target = document.createElement("div");
    let frame: ReturnType<typeof mount> | undefined;

    beforeEach(() => {
        currentRoomStore.set(undefined);
        gameSceneIsLoadedStore.set(false);
        loaderVisibleStore.set(false);
        loginSceneVisibleStore.set(false);
        selectCharacterSceneVisibleStore.set(false);
        selectCompanionSceneVisibleStore.set(false);
        enableCameraSceneVisibilityStore.hideEnableCameraScene();
        pwaInstallSceneVisibleStore.set(false);
        errorStore.clearClosableMessages();
        errorScreen.set(undefined);
        mapDeletedPromptStore.set(false);
        chatVisibilityStore.set(false);
        navChat.switchToChat();
        closeSidePanel();
        closePreferences();
        unread.set(0);
        pill.set({ summary: { kind: "unknown" }, nearest: [] });
        Object.defineProperty(window, "innerWidth", { configurable: true, value: 500 });
    });

    afterEach(async () => {
        const mounted = frame;
        frame = undefined;
        if (mounted) await unmount(mounted);
        target.replaceChildren();
    });

    function drawShell() {
        const room = office(true);
        managed.room = room;
        currentRoomStore.set(room);
        gameSceneIsLoadedStore.set(true);
        document.body.append(target);
        frame = mount(Frame, {
            target,
            props: { children: createRawSnippet(() => ({ render: () => "<div></div>" })) },
        });
        flushSync();
    }

    const railButtons = () => [...target.querySelectorAll<HTMLButtonElement>("nav.rail button")];
    const chatButton = () => {
        const button = railButtons()[3];
        if (!button) throw new Error("no chat button in the rail");
        return button;
    };
    /** The words of the visible name, without the shortcut beside it. */
    const visibleName = (button: HTMLButtonElement) => {
        const name = button.querySelector("[data-rail-name]")?.cloneNode(true) as HTMLElement | undefined;
        name?.querySelector("kbd")?.remove();
        return name?.textContent?.trim();
    };

    it("gives each of the five buttons an accessible name of its own, and the same name to be seen beside it", () => {
        drawShell();

        const names = railButtons().map((button) => button.getAttribute("aria-label"));
        expect(names).toEqual([
            "konclui.officeMenu",
            "konclui.peopleList.searchLabel",
            // No people count has arrived yet: the name says so.
            "konclui.people, konclui.countUnavailable",
            "konclui.chat",
            "konclui.settings",
        ]);
        for (const button of railButtons()) {
            expect(visibleName(button)).toBe(button.getAttribute("aria-label"));
            // The name is the label's, with or without the visible copy: the copy is not read a second time.
            expect(button.querySelector("[data-rail-name]")?.getAttribute("aria-hidden")).toBe("true");
            // No native tooltip: it needs a hover, and it would say the name twice to a screen reader.
            expect(button.hasAttribute("title")).toBe(false);
        }
    });

    it("shows the search shortcut beside the name, and tells assistive technology the same keys", () => {
        drawShell();
        const search = railButtons()[1];

        expect(search.querySelector("[data-rail-name] kbd")?.textContent).toMatch(/K$/);
        expect(search.getAttribute("aria-keyshortcuts")).toMatch(/^(Meta|Control)\+K$/);
    });

    it("shows no badge on the chat button while nothing is unread", () => {
        drawShell();

        expect(target.querySelector('[data-testid="rail-unread"]')).toBeNull();
        expect(chatButton().getAttribute("aria-label")).toBe("konclui.chat");
    });

    it("counts the unread messages on the chat button, in a badge and in its name", () => {
        drawShell();

        unread.set(3);
        flushSync();

        const badge = chatButton().querySelector('[data-testid="rail-unread"]');
        expect(badge?.textContent).toBe("3");
        // The count is read once, from the name.
        expect(badge?.getAttribute("aria-hidden")).toBe("true");
        expect(chatButton().getAttribute("aria-label")).toBe('konclui.chat, chat.a11y.unreadCount{"count":3}');
        expect(visibleName(chatButton())).toBe(chatButton().getAttribute("aria-label"));
    });

    it("stops the badge at 99+, as the dock's does, and keeps the real count in the name", () => {
        drawShell();

        unread.set(250);
        flushSync();

        expect(chatButton().querySelector('[data-testid="rail-unread"]')?.textContent).toBe("99+");
        expect(chatButton().getAttribute("aria-label")).toBe('konclui.chat, chat.a11y.unreadCount{"count":250}');
    });

    it("takes the badge away when the messages are read", () => {
        drawShell();
        unread.set(2);
        flushSync();

        unread.set(0);
        flushSync();

        expect(target.querySelector('[data-testid="rail-unread"]')).toBeNull();
        expect(chatButton().getAttribute("aria-label")).toBe("konclui.chat");
    });

    const peopleButton = () => {
        const button = railButtons()[2];
        if (!button) throw new Error("no people button in the rail");
        return button;
    };
    const searchButton = () => railButtons()[1];
    const headcount = () => peopleButton().querySelector('[data-testid="rail-headcount"]');
    const online = (count: number, nearCount: number | undefined = undefined): PeopleSummary => ({
        kind: "others",
        online: count,
        nearCount,
    });
    const setPeople = (summary: PeopleSummary) => {
        pill.set({ summary, nearest: [] });
        flushSync();
    };

    describe("the People button's headcount", () => {
        it("draws no number while the world's list has not synchronised, and says the count is unavailable, never zero", () => {
            drawShell();

            expect(headcount()).toBeNull();
            expect(peopleButton().getAttribute("aria-label")).toBe("konclui.people, konclui.countUnavailable");
            expect(visibleName(peopleButton())).toBe(peopleButton().getAttribute("aria-label"));
            expect(peopleButton().getAttribute("aria-label")).not.toMatch(/\d/);
            expect(peopleButton().textContent).not.toMatch(/\d/);
        });

        it("shows how many people are online in a badge, and in the name with how many are near", () => {
            drawShell();

            setPeople(online(12, 3));

            expect(headcount()?.textContent).toBe("12");
            expect(peopleButton().getAttribute("aria-label")).toBe(
                'konclui.people, konclui.pill.online{"count":12}, konclui.nearby{"count":3}',
            );
            expect(visibleName(peopleButton())).toBe(peopleButton().getAttribute("aria-label"));
        });

        it("hides the badge from assistive technology, so that the number is read once, from the name", () => {
            drawShell();

            setPeople(online(12, 3));

            expect(headcount()?.getAttribute("aria-hidden")).toBe("true");
        });

        it("leaves out the nearby count until the scene has read its surroundings, and keeps a real zero", () => {
            drawShell();

            setPeople(online(12, undefined));
            expect(peopleButton().getAttribute("aria-label")).toBe('konclui.people, konclui.pill.online{"count":12}');

            setPeople(online(12, 0));
            expect(peopleButton().getAttribute("aria-label")).toBe(
                'konclui.people, konclui.pill.online{"count":12}, konclui.nearby{"count":0}',
            );
        });

        it("counts the user alone as one person online, with no nearby count to say", () => {
            drawShell();

            setPeople({ kind: "alone" });

            expect(headcount()?.textContent).toBe("1");
            expect(peopleButton().getAttribute("aria-label")).toBe('konclui.people, konclui.pill.online{"count":1}');
        });

        it("stops the badge at 99+ and keeps the real count in the name", () => {
            drawShell();

            setPeople(online(250));

            expect(headcount()?.textContent).toBe("99+");
            expect(peopleButton().getAttribute("aria-label")).toContain('{"count":250}');
        });

        it("takes the number away when the count becomes unavailable again, instead of showing zero", () => {
            drawShell();
            setPeople(online(12, 3));

            setPeople({ kind: "unknown" });

            expect(headcount()).toBeNull();
            expect(peopleButton().getAttribute("aria-label")).toBe("konclui.people, konclui.countUnavailable");
        });

        it("keeps the headcount on the People button and the unread count on the chat button, each its own", () => {
            drawShell();

            setPeople(online(12));
            unread.set(3);
            flushSync();

            expect(headcount()?.textContent).toBe("12");
            expect(peopleButton().querySelector('[data-testid="rail-unread"]')).toBeNull();
            expect(chatButton().querySelector('[data-testid="rail-unread"]')?.textContent).toBe("3");
            expect(chatButton().querySelector('[data-testid="rail-headcount"]')).toBeNull();
        });
    });

    // The rail has two buttons for one panel, on purpose. People is the panel's switch; Search is a command.
    describe("the Search and People buttons", () => {
        it("have a name each, which do not say the same thing", () => {
            drawShell();
            setPeople(online(12, 3));

            expect(searchButton().getAttribute("aria-label")).toBe("konclui.peopleList.searchLabel");
            expect(peopleButton().getAttribute("aria-label")).not.toBe(searchButton().getAttribute("aria-label"));
            expect(visibleName(searchButton())).toBe("konclui.peopleList.searchLabel");
        });

        it("make only People a switch: it says whether the panel is open, and Search, a command, does not", () => {
            drawShell();

            expect(peopleButton().getAttribute("aria-pressed")).toBe("false");
            expect(searchButton().hasAttribute("aria-pressed")).toBe(false);

            peopleButton().click();
            flushSync();
            expect(peopleButton().getAttribute("aria-pressed")).toBe("true");
            expect(searchButton().hasAttribute("aria-pressed")).toBe(false);
        });

        it("close the panel on a second press of People, and never on a second press of Search", () => {
            drawShell();

            searchButton().click();
            flushSync();
            expect(peopleButton().getAttribute("aria-pressed")).toBe("true");

            searchButton().click();
            flushSync();
            expect(peopleButton().getAttribute("aria-pressed")).toBe("true");

            peopleButton().click();
            flushSync();
            expect(peopleButton().getAttribute("aria-pressed")).toBe("false");
        });

        it("both point at the panel while it is open, and at nothing while it is not there", () => {
            drawShell();
            expect(searchButton().hasAttribute("aria-controls")).toBe(false);
            expect(peopleButton().hasAttribute("aria-controls")).toBe(false);

            searchButton().click();
            flushSync();

            expect(searchButton().getAttribute("aria-controls")).toBe("konclui-side-panel");
            expect(peopleButton().getAttribute("aria-controls")).toBe("konclui-side-panel");
            expect(target.querySelector("#konclui-side-panel")).not.toBeNull();
        });
    });

    // A finger has no hover: the button it used says its name beside it for a moment.
    describe("the name of a button that a finger used", () => {
        const lift = (button: Element, pointerType: string) => {
            button.dispatchEvent(Object.assign(new MouseEvent("pointerup", { bubbles: true }), { pointerType }));
            flushSync();
        };
        const named = () =>
            [...target.querySelectorAll("[data-rail-name]")].filter((name) => name.classList.contains("named"));

        beforeEach(() => {
            vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        });
        afterEach(() => {
            vi.useRealTimers();
        });

        it("shows when a finger lifts from the button, and goes after two seconds", () => {
            drawShell();
            expect(named()).toHaveLength(0);

            lift(searchButton(), "touch");
            expect(named()).toEqual([searchButton().querySelector("[data-rail-name]")]);

            vi.advanceTimersByTime(1999);
            flushSync();
            expect(named()).toHaveLength(1);

            vi.advanceTimersByTime(1);
            flushSync();
            expect(named()).toHaveLength(0);
        });

        it("names a pen as well, and one button at a time: the last one used", () => {
            drawShell();

            lift(searchButton(), "pen");
            lift(peopleButton(), "touch");

            expect(named()).toEqual([peopleButton().querySelector("[data-rail-name]")]);
        });

        it("names the logo and the gear too: every rail button says what it is", () => {
            drawShell();

            lift(railButtons()[0], "touch");
            expect(named()).toEqual([railButtons()[0].querySelector("[data-rail-name]")]);

            lift(railButtons()[4], "touch");
            expect(named()).toEqual([railButtons()[4].querySelector("[data-rail-name]")]);
        });

        it("leaves a mouse alone, which has the hover, and a click that no pointer made, which is the keyboard's", () => {
            drawShell();

            lift(searchButton(), "mouse");
            expect(named()).toHaveLength(0);

            searchButton().click();
            flushSync();
            expect(named()).toHaveLength(0);
        });

        it("still acts: naming the button does not take its press", () => {
            drawShell();

            lift(peopleButton(), "touch");
            peopleButton().click();
            flushSync();

            expect(peopleButton().getAttribute("aria-pressed")).toBe("true");
        });
    });
});

// jsdom runs no hover and no media query, so when a name shows, and how the counts are drawn, is pinned on the rules as
// written.
describe("the rail's style", () => {
    const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "Frame.svelte"), "utf8");
    const style = source.slice(source.indexOf("<style>") + "<style>".length, source.indexOf("</style>"));

    type Rule = { media: string | undefined; selector: string; body: string };
    // Every rule of the style with the media query it sits in: a walk over the braces, with the comments dropped first.
    function rules(): Rule[] {
        const found: Rule[] = [];
        const preludes: string[] = [];
        let text = "";
        for (const character of style.replace(/\/\*[\s\S]*?\*\//g, "")) {
            if (character === "{") {
                preludes.push(text.trim());
                text = "";
            } else if (character === "}") {
                const selector = preludes.pop() ?? "";
                const media = preludes.find((prelude) => prelude.startsWith("@media"))?.replace(/^@media\s*/, "");
                if (!selector.startsWith("@")) found.push({ media, selector, body: text });
                text = "";
            } else {
                text += character;
            }
        }
        return found;
    }
    /** The rule that has this selector among its own, inside the media query given (`undefined` for none). */
    const ruleFor = (media: string | undefined, selector: string): Rule | undefined =>
        rules().find(
            (rule) => rule.media === media && rule.selector.split(",").some((part) => part.trim() === selector),
        );

    it("hides the name at rest without taking it from the page, and never lets it take the pointer", () => {
        const name = ruleFor(undefined, ".rail-name");

        expect(name?.body).toMatch(/visibility:\s*hidden/);
        expect(name?.body).toMatch(/pointer-events:\s*none/);
        expect(name?.body).not.toMatch(/display:\s*none/);
    });

    it("shows the name with the keyboard focus, at once, and not only on hover", () => {
        const focused = ruleFor(undefined, ".rail button:focus-visible .rail-name");

        expect(focused?.body).toMatch(/visibility:\s*visible/);
        expect(focused?.body).toMatch(/transition-delay:\s*0s/);
    });

    it("shows the name on hover, after half a second, and only where there is a hover", () => {
        const hover = ruleFor("(hover: hover)", ".rail button:hover .rail-name");

        expect(hover?.body).toMatch(/visibility:\s*visible/);
        expect(hover?.body).toMatch(/transition-delay:\s*500ms/);
        expect(rules().filter((rule) => /:hover/.test(rule.selector) && rule.media !== "(hover: hover)")).toEqual([]);
    });

    // The owner's rule: nothing essential on hover only. A tablet has no hover, so the name has two more ways to show.
    it("shows the name while a finger holds the button, after the same half second, where there is no hover", () => {
        const held = ruleFor("(hover: none)", ".rail button:active .rail-name");

        expect(held?.body).toMatch(/visibility:\s*visible/);
        expect(held?.body).toMatch(/opacity:\s*1/);
        expect(held?.body).toMatch(/transition-delay:\s*500ms/);
    });

    it("shows the name of the button that was just used, at once, whatever the pointer", () => {
        const used = ruleFor(undefined, ".rail-name.named");

        expect(used?.body).toMatch(/visibility:\s*visible/);
        expect(used?.body).toMatch(/opacity:\s*1/);
        expect(used?.body).toMatch(/transition-delay:\s*0s/);
    });

    it("does not let the hold select text or open the system's callout, so that the hold only names", () => {
        const touch = ruleFor("(hover: none)", ".rail button");

        expect(touch?.body).toMatch(/user-select:\s*none/);
        expect(touch?.body).toMatch(/-webkit-touch-callout:\s*none/);
    });

    it("keeps the wait of the hold under reduced motion, so that a tap does not flash the name", () => {
        expect(ruleFor("(prefers-reduced-motion: reduce)", ".rail-name")?.body).toMatch(/transition:\s*none/);
        expect(
            ruleFor("(hover: none) and (prefers-reduced-motion: reduce)", ".rail button:active .rail-name")?.body,
        ).toMatch(/opacity 0s linear 500ms/);
    });

    it("lifts the rail over the side panel while a name shows, so the card does not cover it", () => {
        const lifted = (media: string | undefined, selector: string) =>
            ruleFor(media, selector)?.body.match(/z-index:\s*31/);

        expect(lifted(undefined, ".rail:has(button:focus-visible)")).not.toBeNull();
        expect(lifted(undefined, ".rail:has(.rail-name.named)")).not.toBeNull();
        expect(lifted("(hover: hover)", ".rail:has(button:hover)")).not.toBeNull();
        expect(lifted("(hover: none)", ".rail:has(button:active)")).not.toBeNull();
    });

    it("draws the unread and the headcount in one shape, on the radius token, and says no status by colour alone", () => {
        const own = (selector: string) =>
            rules().find((rule) => rule.media === undefined && rule.selector.trim() === selector);
        const common = rules().find(
            (rule) =>
                rule.media === undefined &&
                rule.selector
                    .split(",")
                    .map((part) => part.trim())
                    .join() === ".unread,.headcount",
        );

        expect(common?.body).toMatch(/border-radius:\s*var\(--k-radius-pill\)/);
        expect(common?.body).toMatch(/min-width:\s*18px/);
        // A neutral number, next to the chat's green one: the two counts do not read as one.
        expect(own(".headcount")?.body).toMatch(/background:\s*var\(--k-elevated\)/);
        expect(own(".unread")?.body).toMatch(/background:\s*var\(--k-success\)/);
        // Forced colours drop the fill and the ring: the border keeps both counts readable.
        const forced = rules().find(
            (rule) => rule.media === "(forced-colors: active)" && /\.headcount/.test(rule.selector),
        );
        expect(forced?.body).toMatch(/border:\s*1px solid CanvasText/);
    });

    it("writes no raw radius where the shell has a token: the buttons, the pill, the key cap, the badges and the logo", () => {
        const radii = rules()
            .map((rule) => /(?:^|[;\s])border-radius:\s*([^;]+);/.exec(rule.body)?.[1].trim())
            .filter((value): value is string => value !== undefined);

        expect(radii.filter((value) => /^(6|9|10|22)px$/.test(value))).toEqual([]);
    });
});

// The panel's width follows the window on a wide screen; the stylesheet keeps the narrowest as the variable's own value.
describe("the side panel's width", () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const source = readFileSync(join(here, "Frame.svelte"), "utf8");
    const target = document.createElement("div");
    let frame: ReturnType<typeof mount> | undefined;

    beforeEach(() => {
        loaderVisibleStore.set(false);
        errorScreen.set(undefined);
        chatVisibilityStore.set(false);
        closeSidePanel();
    });

    afterEach(async () => {
        const mounted = frame;
        frame = undefined;
        if (mounted) await unmount(mounted);
        target.replaceChildren();
        coWebsites.removeAll();
    });

    function drawShell(width: number) {
        Object.defineProperty(window, "innerWidth", { configurable: true, value: width });
        const room = office(true);
        managed.room = room;
        currentRoomStore.set(room);
        gameSceneIsLoadedStore.set(true);
        document.body.append(target);
        frame = mount(Frame, {
            target,
            props: { children: createRawSnippet(() => ({ render: () => "<div></div>" })) },
        });
        flushSync();
        const element = target.querySelector<HTMLElement>(".office-frame");
        if (!element) throw new Error("no frame");
        return element;
    }
    const panelWidthOf = (element: HTMLElement) => element.style.getPropertyValue("--panel-width");

    it("keeps the stylesheet's value, which is the narrowest, as the variable's own", () => {
        expect(new RegExp(`--panel-width:\\s*${PANEL_WIDTH_MIN}px;`).test(source)).toBe(true);
    });

    it("sets nothing where the panel is as narrow as the stylesheet says: a laptop, a tablet", () => {
        expect(panelWidthOf(drawShell(1024))).toBe("");
    });

    it("widens the panel with a wide window, so that the chat has a longer line", () => {
        expect(panelWidthOf(drawShell(1440))).toBe("374px");
    });

    it("grows and shrinks with the window while the panel is open", () => {
        const element = drawShell(1280);
        expect(panelWidthOf(element)).toBe("333px");

        Object.defineProperty(window, "innerWidth", { configurable: true, value: 1920 });
        window.dispatchEvent(new Event("resize"));
        flushSync();
        expect(panelWidthOf(element)).toBe("386px");

        Object.defineProperty(window, "innerWidth", { configurable: true, value: 1000 });
        window.dispatchEvent(new Event("resize"));
        flushSync();
        expect(panelWidthOf(element)).toBe("");
    });

    it("keeps the narrowest beside a co-website, whose column the page and the game share", () => {
        const page = { getId: () => "page", getUrl: () => new URL("https://page.example"), getWidthPercent: () => 0 };
        coWebsites.add(page as unknown as CoWebsite);
        const element = drawShell(1920);
        flushSync();

        expect(element.classList.contains("shares-map")).toBe(true);
        expect(panelWidthOf(element)).toBe("");
    });
});
