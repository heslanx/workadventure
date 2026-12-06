// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import { get, readable, writable } from "svelte/store";

const stores = vi.hoisted(() => ({ modalStack: [] as unknown[] }));

// The panel content, icons, i18n and blocker are not under test: only the sidebar's Escape and focus contract is.
vi.mock("./Components/Chat.svelte", () => ({ default: () => undefined }));
vi.mock("@wa-icons", () => {
    const icon = () => undefined;
    return {
        IconX: icon,
        IconArrowDown: icon,
        IconCopy: icon,
        IconMessageCircle2: icon,
        IconPencil: icon,
        IconTrash: icon,
    };
});
vi.mock("../Utils/screenBlocker", () => ({ blocker: () => undefined }));
vi.mock("../Utils/reducedMotion", () => ({ fly: () => ({ duration: 0 }) }));
vi.mock("../../i18n/i18n-svelte", () => {
    const translation: object = new Proxy(() => "", { get: () => translation });
    return { default: readable(translation) };
});
vi.mock("./Stores/SelectRoomStore", () => ({ selectedRoomStore: writable(undefined) }));
vi.mock("./ChatSidebarWidthStore", () => ({
    chatSidebarWidthStore: writable(335),
    hideActionBarStoreBecauseOfChatBar: writable(false),
}));
vi.mock("../Stores/MenuStore", () => ({ menuVisiblilityStore: writable(false) }));
vi.mock("@wa-modals", () => ({
    modals: {
        get stack() {
            return stores.modalStack;
        },
    },
}));

import { chatVisibilityStore } from "../Stores/ChatStore";
import { modalVisibilityStore } from "../Stores/ModalStore";
import ChatSidebar from "./ChatSidebar.svelte";
import MessageMoreMenu from "./Components/Room/MessageMoreMenu.svelte";

let target: HTMLElement;
let component: ReturnType<typeof mount>;
let chatButton: HTMLButtonElement;

function open() {
    chatVisibilityStore.set(true);
    flushSync();
}

function pressEscape(init: KeyboardEventInit = {}, from: Element = document.activeElement ?? document.body) {
    const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true, ...init });
    from.dispatchEvent(event);
    flushSync();
    return event;
}

describe("ChatSidebar Escape", () => {
    beforeEach(() => {
        chatButton = document.createElement("button");
        chatButton.dataset.testid = "chat-btn";
        document.body.appendChild(chatButton);
        target = document.createElement("div");
        document.body.appendChild(target);
        component = mount(ChatSidebar, { target });
        flushSync();
    });

    afterEach(async () => {
        chatVisibilityStore.set(false);
        modalVisibilityStore.set(false);
        stores.modalStack = [];
        await unmount(component);
        target.remove();
        chatButton.remove();
    });

    it("closes the chat opened from the game and moves the focus to the chat button, not the body", () => {
        (document.activeElement as HTMLElement | null)?.blur();
        open();

        const event = pressEscape();

        expect(get(chatVisibilityStore)).toBe(false);
        expect(event.defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(chatButton);
    });

    it("gives the focus back to the control that opened the chat", () => {
        const opener = document.createElement("button");
        document.body.appendChild(opener);
        opener.focus();
        open();
        target.querySelector<HTMLElement>("#resize-bar")?.focus();

        pressEscape();

        expect(get(chatVisibilityStore)).toBe(false);
        expect(document.activeElement).toBe(opener);
        opener.remove();
    });

    it("keeps the chat open when a nested control already consumed Escape, and closes on the next one", () => {
        open();
        const inner = target.querySelector<HTMLElement>("#resize-bar");
        if (inner === null) throw new Error("The panel was not rendered");
        const consume = (event: KeyboardEvent) => event.preventDefault();
        inner.addEventListener("keydown", consume, { once: true });

        pressEscape({}, inner);
        expect(get(chatVisibilityStore)).toBe(true);

        pressEscape({}, inner);
        expect(get(chatVisibilityStore)).toBe(false);
    });

    describe("with a message menu opened after the chat", () => {
        let menu: ReturnType<typeof mount> | undefined;
        let onClose: ReturnType<typeof vi.fn<() => void>>;

        beforeEach(() => {
            open();
            onClose = vi.fn(() => {
                const currentMenu = menu;
                menu = undefined;
                if (currentMenu) {
                    unmount(currentMenu).catch(() => {});
                }
            });
            menu = mount(MessageMoreMenu, { target, props: { onClose, onEdit: () => undefined } });
            flushSync();
        });

        afterEach(async () => {
            const currentMenu = menu;
            menu = undefined;
            if (currentMenu) await unmount(currentMenu);
        });

        it("closes only the menu on the first Escape and the chat on the next one", () => {
            pressEscape();
            expect(onClose).toHaveBeenCalledOnce();
            expect(target.querySelector('[data-testid="messageMoreMenu"]')).toBeNull();
            expect(get(chatVisibilityStore)).toBe(true);

            pressEscape();
            expect(get(chatVisibilityStore)).toBe(false);
        });

        it("keeps both the menu and the chat open during an IME composition", () => {
            pressEscape({ isComposing: true });

            expect(onClose).not.toHaveBeenCalled();
            expect(get(chatVisibilityStore)).toBe(true);
        });
    });

    it("ignores Escape while an IME composition is running", () => {
        open();

        pressEscape({ isComposing: true });

        expect(get(chatVisibilityStore)).toBe(true);
    });

    it("leaves the chat open when a global modal takes Escape, even if its window listener hides it first", () => {
        const hideModal = (event: KeyboardEvent) => {
            if (event.key === "Escape") modalVisibilityStore.set(false);
        };
        window.addEventListener("keydown", hideModal);
        modalVisibilityStore.set(true);
        open();

        pressEscape();

        expect(get(modalVisibilityStore)).toBe(false);
        expect(get(chatVisibilityStore)).toBe(true);
        window.removeEventListener("keydown", hideModal);
    });

    it("leaves the chat open while a modal from the modal stack is showing", () => {
        stores.modalStack = [{}];
        open();

        pressEscape();

        expect(get(chatVisibilityStore)).toBe(true);
    });
});
