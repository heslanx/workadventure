// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import { get } from "svelte/store";
import { openPwaInstall } from "../stores/gameCommands";
import { restartTour } from "../stores/generalSettings";
import { closePreferences, openPreferences, preferencesStore } from "../stores/preferencesStore";
import GeneralPane from "./GeneralPane.svelte";

// The rows of the general section that hand the member to something else, and what each one says about the cost.

vi.mock("../../../../i18n/i18n-svelte", async () => {
    const { readable } = await import("svelte/store");
    const path = (keys: string[]): unknown =>
        new Proxy((values?: unknown) => keys.join(".") + (values === undefined ? "" : JSON.stringify(values)), {
            get: (_target, key) => (typeof key === "string" ? path([...keys, key]) : undefined),
        });
    return { LL: readable(path([])), locale: readable("en-US") };
});
// The invitation and the desktop app have sections of their own.
vi.mock("./InviteSection.svelte", () => ({ default: () => undefined }));
vi.mock("./DesktopAppSection.svelte", () => ({ default: () => undefined }));
vi.mock("../../../Stores/MenuStore", async () => {
    const { readable } = await import("svelte/store");
    return {
        SubMenusInterface: { aboutRoom: "credits", contact: "contact", report: "report" },
        subMenusStore: readable([]),
    };
});
vi.mock("../../../Stores/PwaInstallStore", async () => {
    const { readable } = await import("svelte/store");
    return { pwaInstallProfileMenuEligibleStore: readable(true) };
});
vi.mock("../../../Stores/StreamableCollectionStore", async () => {
    const { writable } = await import("svelte/store");
    return { isInActiveConversationStore: writable(false) };
});
vi.mock("../../../Utils/locales", () => ({ displayableLocales: [] }));
vi.mock("../stores/generalSettings", async () => {
    const { readable } = await import("svelte/store");
    return {
        fullscreenAvailable: () => false,
        isFullscreen: () => false,
        keepFullscreenOff: vi.fn(),
        openUpstreamMenu: vi.fn(),
        restartTour: vi.fn(),
        setFullscreen: vi.fn(() => Promise.resolve()),
        setLanguage: vi.fn(),
        visibleUpstreamMenus: readable([
            { key: "credits", type: "translated" },
            { key: "contact", type: "translated" },
            { key: "report", type: "translated" },
            { key: "map-menu", type: "scripting", label: "Map menu" },
        ]),
    };
});
vi.mock("../stores/gameCommands", () => ({ openPwaInstall: vi.fn() }));

const L = "konclui.preferences.leave";
const G = "konclui.preferences.general";

describe("the general section", () => {
    const target = document.createElement("div");
    let pane: ReturnType<typeof mount> | undefined;

    beforeEach(() => {
        document.body.append(target);
        openPreferences("general");
        pane = mount(GeneralPane, { target });
        flushSync();
    });

    afterEach(async () => {
        closePreferences();
        const mounted = pane;
        pane = undefined;
        if (mounted) await unmount(mounted);
        target.replaceChildren();
        vi.clearAllMocks();
    });

    function row(title: string): HTMLButtonElement {
        const found = [...target.querySelectorAll<HTMLButtonElement>(".k-pref-row")].find(
            (element) => element.querySelector("b")?.textContent === title,
        );
        if (!found) throw new Error(`no row ${title}`);
        return found;
    }
    const question = () => target.querySelector<HTMLElement>('[role="group"]');
    function press(element: HTMLElement | undefined): void {
        if (!element) throw new Error("nothing to press");
        element.focus();
        element.click();
        flushSync();
    }

    it("asks before the install leaves the office: it does not open on the first press", () => {
        expect(row(`${G}.installApp`).dataset.kind).toBe("leaves");

        press(row(`${G}.installApp`));

        expect(openPwaInstall).not.toHaveBeenCalled();
        expect(get(preferencesStore).open).toBe(true);
        expect(question()?.textContent).toContain(`${L}.consequence{"reason":"${L}.reasonInstall"}`);
    });

    it("installs once the member confirms, and closes the dialog", () => {
        press(row(`${G}.installApp`));

        press(question()?.querySelectorAll("button")[1]);

        expect(openPwaInstall).toHaveBeenCalledOnce();
        expect(get(preferencesStore).open).toBe(false);
    });

    it("stays when the member says so, with the focus on the install row", () => {
        press(row(`${G}.installApp`));

        press(question()?.querySelectorAll("button")[0]);

        expect(openPwaInstall).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(row(`${G}.installApp`));
    });

    it("marks the rows that hand the member to another screen as opening outside the dialog", () => {
        for (const title of [`${G}.contact`, `${G}.report`, "Map menu"]) {
            expect(row(title).dataset.kind).toBe("outside");
        }
    });

    it("shows the map credits inside preferences", () => {
        press(row(`${G}.credits`));
        expect(get(preferencesStore)).toEqual({ open: true, pane: "credits" });
    });

    it("keeps the tour a plain action, with no glyph, which closes the dialog and starts the tour", () => {
        const tour = row(`${G}.tour`);

        expect(tour.dataset.kind).toBe("action");
        expect(tour.querySelector("svg")).toBeNull();

        press(tour);

        expect(restartTour).toHaveBeenCalledOnce();
        expect(get(preferencesStore).open).toBe(false);
    });
});
