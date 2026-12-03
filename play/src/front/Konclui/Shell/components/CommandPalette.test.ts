// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import type { PeoplePanelState } from "../../Presence/stores/peopleListStore";

const mocks = vi.hoisted(() => ({
    openPreferences: vi.fn(),
    toggleOfficeMenu: vi.fn(),
    walkToDesk: vi.fn().mockResolvedValue(undefined),
    goToPerson: vi.fn(),
    showPeople: vi.fn().mockReturnValue(true),
    toggleChat: vi.fn(),
    togglePeople: vi.fn(),
    requestSearchFocus: vi.fn(),
}));

vi.mock("../../../../i18n/i18n-svelte", async () => {
    const { readable } = await import("svelte/store");
    const path = (keys: string[]): unknown =>
        new Proxy((values?: unknown) => keys.join(".") + (values === undefined ? "" : JSON.stringify(values)), {
            get: (_target, key) => (typeof key === "string" ? path([...keys, key]) : undefined),
        });
    const LL = readable(path([]));
    return { LL, default: LL };
});
vi.mock("../../../WebRtc/DeviceUtils", () => ({ isMac: () => false }));
vi.mock("../../Preferences/stores/preferencesStore", () => ({ openPreferences: mocks.openPreferences }));
vi.mock("../../OfficeMenu/stores/officeMenuStore", () => ({ toggleOfficeMenu: mocks.toggleOfficeMenu }));
vi.mock("../../Focus/stores/deskCommands", () => ({ walkToDesk: mocks.walkToDesk }));
vi.mock("../../Presence/stores/presenceCommands", () => ({ goToPerson: mocks.goToPerson }));
vi.mock("../../Presence/stores/peopleSearchStore", () => ({ requestSearchFocus: mocks.requestSearchFocus }));
vi.mock("../stores/sidePanelStore", () => ({
    showPeople: mocks.showPeople,
    toggleChat: mocks.toggleChat,
    togglePeople: mocks.togglePeople,
}));
vi.mock("../../Presence/stores/peopleListStore", async () => {
    const { writable } = await import("svelte/store");
    const state: PeoplePanelState = {
        phase: "ready",
        mode: "everyone",
        count: 2,
        me: undefined,
        rows: [
            {
                key: "room_ana",
                uuid: "uuid-ana",
                playUri: "https://office.example/room",
                name: "Ana Paula",
                place: undefined,
                status: 1,
                elsewhere: false,
                roomName: "Kitchen",
            },
        ],
        users: new Map(),
        cutOf: undefined,
        empty: undefined,
        canChooseEveryone: false,
        searching: false,
    };
    return { peoplePanelStore: writable(state) };
});

import { closeCommandPalette, openCommandPalette } from "../stores/commandPaletteStore";
import CommandPalette from "./CommandPalette.svelte";

describe("CommandPalette", () => {
    const target = document.createElement("div");
    let mounted: ReturnType<typeof mount> | undefined;
    let trigger: HTMLButtonElement;

    beforeEach(() => {
        vi.clearAllMocks();
        closeCommandPalette({ returnFocus: false });
        document.body.append(target);
        trigger = document.createElement("button");
        trigger.textContent = "Trigger";
        target.append(trigger);
    });

    afterEach(async () => {
        closeCommandPalette({ returnFocus: false });
        const current = mounted;
        mounted = undefined;
        if (current) await unmount(current);
        target.replaceChildren();
    });

    it("focuses search input on open, filters people and preferences, and runs actions via Enter", async () => {
        mounted = mount(CommandPalette, { target });
        openCommandPalette(trigger);
        flushSync();
        await Promise.resolve();

        const input = target.querySelector<HTMLInputElement>('[data-testid="command-palette-input"]');
        expect(input).not.toBeNull();
        expect(document.activeElement).toBe(input);

        if (!input) throw new Error("missing input");
        input.value = "Ana";
        input.dispatchEvent(new Event("input", { bubbles: true }));
        flushSync();

        const options = [...target.querySelectorAll<HTMLButtonElement>('[role="option"]')];
        expect(options).toHaveLength(1);
        expect(options[0].dataset.commandId).toBe("person:room_ana");

        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
        flushSync();

        expect(mocks.goToPerson).toHaveBeenCalledWith({
            uuid: "uuid-ana",
            playUri: "https://office.example/room",
            name: "Ana Paula",
        });
        expect(target.querySelector('[data-testid="command-palette-dialog"]')).toBeNull();
    });

    it("navigates with arrows and restores focus to opener on Escape", async () => {
        mounted = mount(CommandPalette, { target });
        openCommandPalette(trigger);
        flushSync();
        await Promise.resolve();

        const input = target.querySelector<HTMLInputElement>('[data-testid="command-palette-input"]');
        if (!input) throw new Error("missing input");

        input.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
        flushSync();
        const options = [...target.querySelectorAll<HTMLButtonElement>('[role="option"]')];
        expect(options[1].getAttribute("aria-selected")).toBe("true");

        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        flushSync();
        expect(target.querySelector('[data-testid="command-palette-dialog"]')).toBeNull();
        expect(document.activeElement).toBe(trigger);
    });

    it("expands the close button to 44px on coarse pointers as well as mobile viewports", () => {
        const source = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "CommandPalette.svelte"), "utf8");
        const style = source.slice(source.indexOf("<style>"));

        expect(style).toMatch(
            /@media \(pointer: coarse\) \{\s*\.k-palette-close \{\s*min-width: 44px;\s*min-height: 44px;/,
        );
    });
});
