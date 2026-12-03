import { describe, expect, it } from "vitest";
import {
    filterCommandItems,
    groupCommandItems,
    isCommandPaletteShortcut,
    nextActiveIndex,
    type CommandItem,
} from "./commandPalette";

const SAMPLE_ITEMS: readonly CommandItem[] = [
    { id: "action:chat", group: "actions", label: "Open chat", keywords: ["messages"] },
    { id: "action:desk", group: "actions", label: "Go to my desk", keywords: ["walk", "seat"] },
    { id: "person:ana", group: "people", label: "Go to Ana", subtitle: "Kitchen", keywords: ["Ana Paula"] },
    { id: "pref:sounds", group: "preferences", label: "Sounds", keywords: ["audio", "volume"] },
];

describe("commandPalette domain", () => {
    it("matches Ctrl+P on non-Mac and Meta+P on Mac without stealing Ctrl+K or Shift combinations", () => {
        expect(
            isCommandPaletteShortcut(
                { key: "p", ctrlKey: true, metaKey: false, altKey: false, shiftKey: false },
                false,
            ),
        ).toBe(true);
        expect(
            isCommandPaletteShortcut({ key: "P", ctrlKey: false, metaKey: true, altKey: false, shiftKey: false }, true),
        ).toBe(true);
        expect(
            isCommandPaletteShortcut({ key: "p", ctrlKey: true, metaKey: false, altKey: false, shiftKey: true }, false),
        ).toBe(false);
        expect(
            isCommandPaletteShortcut(
                { key: "k", ctrlKey: true, metaKey: false, altKey: false, shiftKey: false },
                false,
            ),
        ).toBe(false);
    });

    it("filters case- and diacritic-insensitively and puts prefix matches ahead of keyword matches", () => {
        expect(filterCommandItems(SAMPLE_ITEMS, "").map((item) => item.id)).toEqual([
            "action:chat",
            "action:desk",
            "person:ana",
            "pref:sounds",
        ]);

        const deskQuery: readonly CommandItem[] = [
            { id: "kw", group: "actions", label: "Workstation zone", keywords: ["desk"] },
            { id: "prefix", group: "preferences", label: "Desktop audio" },
        ];
        expect(filterCommandItems(deskQuery, "desk").map((item) => item.id)).toEqual(["prefix", "kw"]);

        const accented: readonly CommandItem[] = [
            { id: "p1", group: "people", label: "Ir até João" },
            { id: "p2", group: "people", label: "Ir até Maria" },
        ];
        expect(filterCommandItems(accented, "joao").map((item) => item.id)).toEqual(["p1"]);
    });

    it("groups filtered items in section order and drops empty sections", () => {
        const groups = groupCommandItems(filterCommandItems(SAMPLE_ITEMS, "ana"));
        expect(groups).toEqual([
            {
                id: "people",
                items: [
                    {
                        id: "person:ana",
                        group: "people",
                        label: "Go to Ana",
                        subtitle: "Kitchen",
                        keywords: ["Ana Paula"],
                    },
                ],
            },
        ]);
    });

    it("wraps ArrowDown/ArrowUp and supports Home/End", () => {
        expect(nextActiveIndex(0, "ArrowDown", 3)).toBe(1);
        expect(nextActiveIndex(2, "ArrowDown", 3)).toBe(0);
        expect(nextActiveIndex(0, "ArrowUp", 3)).toBe(2);
        expect(nextActiveIndex(2, "Home", 3)).toBe(0);
        expect(nextActiveIndex(0, "End", 3)).toBe(2);
        expect(nextActiveIndex(0, "ArrowDown", 0)).toBeUndefined();
    });
});
