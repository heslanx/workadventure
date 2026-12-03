// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import { get, type writable } from "svelte/store";
import { loadLocale } from "../../../i18n/i18n-util.sync";
import { setLocale } from "../../../i18n/i18n-svelte";

vi.mock("../../Stores/TodoListStore", async () => {
    const { writable } = await import("svelte/store");
    return {
        isTodoListVisibleStore: writable(true),
        todoListsStore: writable(new Map()),
    };
});
vi.mock("../../Stores/MenuStore", async () => {
    const { writable } = await import("svelte/store");
    return {
        userIsConnected: writable(true),
    };
});
vi.mock("../../Administration/AnalyticsClient", () => ({
    analyticsClient: { trackAdminEvent: vi.fn() },
}));
vi.mock("../../Utils/screenBlocker", () => ({
    blocker: () => {},
}));
vi.mock("../../Stores/Utils/externalSvelteComponentService", async () => {
    const { writable } = await import("svelte/store");
    return {
        externalSvelteComponentService: {
            getComponentsByZone: () => writable(new Map()),
        },
    };
});
vi.mock("../ExternalModules/ExternalComponents.svelte", () => ({ default: () => {} }));

const { isTodoListVisibleStore, todoListsStore } = await import("../../Stores/TodoListStore");
const { userIsConnected } = await import("../../Stores/MenuStore");
const { default: TodoList } = await import("./TodoList.svelte");

describe("TodoList", () => {
    const target = document.createElement("div");
    let component: ReturnType<typeof mount> | undefined;

    beforeEach(() => {
        loadLocale("en-US");
        setLocale("en-US");
        isTodoListVisibleStore.set(true);
        (todoListsStore as ReturnType<typeof writable<Map<string, unknown>>>).set(new Map());
        userIsConnected.set(true);
        document.body.append(target);
    });

    afterEach(async () => {
        const mounted = component;
        component = undefined;
        if (mounted) await unmount(mounted);
        target.replaceChildren();
        vi.restoreAllMocks();
    });

    it("renders EmptyState when connected with no todo lists and closes on Escape", () => {
        component = mount(TodoList, { target });
        flushSync();

        const dialog = target.querySelector<HTMLElement>('[role="dialog"]');
        expect(dialog).not.toBeNull();
        expect(dialog?.classList.contains("k-chrome")).toBe(true);

        const empty = target.querySelector('[data-testid="todolist-empty-state"]');
        expect(empty).not.toBeNull();
        expect(empty?.textContent).toContain("No tasks yet");

        dialog?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
        expect(get(isTodoListVisibleStore)).toBe(false);
    });
});
