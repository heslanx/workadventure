export type CommandGroupId = "actions" | "people" | "preferences";

export interface CommandItem {
    readonly id: string;
    readonly group: CommandGroupId;
    readonly label: string;
    readonly subtitle?: string;
    readonly keywords?: readonly string[];
    readonly shortcut?: string;
}

export interface CommandGroup {
    readonly id: CommandGroupId;
    readonly items: readonly CommandItem[];
}

export interface ShortcutKeyEvent {
    readonly key: string;
    readonly ctrlKey: boolean;
    readonly metaKey: boolean;
    readonly altKey: boolean;
    readonly shiftKey: boolean;
}

const DEFAULT_GROUP_ORDER: readonly CommandGroupId[] = ["actions", "people", "preferences"];

function normalizeSearch(value: string): string {
    return value
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .toLowerCase()
        .trim();
}

/** Matches Ctrl+P (Windows/Linux) or ⌘P (macOS), leaving Ctrl+K / ⌘K and Ctrl+Shift+* free. */
export function isCommandPaletteShortcut(event: ShortcutKeyEvent, mac: boolean): boolean {
    const primaryModifier = mac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
    return primaryModifier && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "p";
}

/** Filters command items by diacritic-insensitive token substring match, ranking label prefix matches first. */
export function filterCommandItems(items: readonly CommandItem[], query: string): CommandItem[] {
    const normalizedQuery = normalizeSearch(query);
    if (normalizedQuery === "") return [...items];

    const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
    const matches: Array<{ item: CommandItem; score: number }> = [];

    for (const item of items) {
        const label = normalizeSearch(item.label);
        const subtitle = normalizeSearch(item.subtitle ?? "");
        const keywords = (item.keywords ?? []).map(normalizeSearch).join(" ");
        const haystack = `${label} ${subtitle} ${keywords}`.trim();

        if (!tokens.every((token) => haystack.includes(token))) continue;

        let score = 3;
        if (label.startsWith(normalizedQuery)) {
            score = 0;
        } else if (tokens.every((token) => label.includes(token))) {
            score = 1;
        } else if (subtitle !== "" && tokens.every((token) => subtitle.includes(token))) {
            score = 2;
        }
        matches.push({ item, score });
    }

    return matches.sort((a, b) => a.score - b.score).map((entry) => entry.item);
}

/** Groups non-empty command sections in fixed display order. */
export function groupCommandItems(
    items: readonly CommandItem[],
    order: readonly CommandGroupId[] = DEFAULT_GROUP_ORDER,
): CommandGroup[] {
    const buckets = new Map<CommandGroupId, CommandItem[]>();
    for (const id of order) {
        buckets.set(id, []);
    }
    for (const item of items) {
        let list = buckets.get(item.group);
        if (list === undefined) {
            list = [];
            buckets.set(item.group, list);
        }
        list.push(item);
    }
    const groups: CommandGroup[] = [];
    for (const [id, groupItems] of buckets.entries()) {
        if (groupItems.length > 0) {
            groups.push({ id, items: groupItems });
        }
    }
    return groups;
}

/** Computes the next highlighted command index for ArrowUp, ArrowDown, Home, and End keys. */
export function nextActiveIndex(current: number, key: string, count: number): number | undefined {
    if (count <= 0) return undefined;
    switch (key) {
        case "ArrowDown":
            return current < 0 || current >= count - 1 ? 0 : current + 1;
        case "ArrowUp":
            return current <= 0 ? count - 1 : current - 1;
        case "Home":
            return 0;
        case "End":
            return count - 1;
        default:
            return undefined;
    }
}
