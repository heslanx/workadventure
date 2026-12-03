<script lang="ts" module>
    // One chat menu open at a time. The "…" button stops its click, so an open menu never sees that click as
    // outside: opening a menu closes the other one itself.
    let closeOpenMenu: (() => void) | undefined;
</script>

<script lang="ts">
    import type { Snippet } from "svelte";
    import MenuSurface from "../../Components/UI/MenuSurface.svelte";
    import Tooltip from "../../Components/UI/Tooltip.svelte";
    import { IconDots } from "@wa-icons";

    interface Props {
        /** Accessible name of the "…" button, e.g. "Options for general". */
        label: string;
        buttonClass: string;
        menuClass: string;
        iconSize?: string;
        dataTestId?: string;
        onopen?: () => void;
        /** Menu items: RoomOption buttons (role="menuitem"). Activating one closes the menu. */
        children: Snippet;
    }

    let { label, buttonClass, menuClass, iconSize = "16", dataTestId, onopen, children }: Props = $props();

    let open = $state(false);
    let focusFirstItem = $state(false);
    let button: HTMLButtonElement | undefined = $state();
    let wrapper: HTMLDivElement | undefined = $state();

    function items(): HTMLElement[] {
        return wrapper
            ? Array.from(
                  wrapper.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled], [aria-disabled="true"])'),
              )
            : [];
    }

    const closeThisMenu = () => close(false);

    function openMenu(shouldFocusFirstItem: boolean) {
        if (closeOpenMenu !== closeThisMenu) closeOpenMenu?.();
        closeOpenMenu = closeThisMenu;
        focusFirstItem = shouldFocusFirstItem;
        open = true;
        onopen?.();
    }

    function close(focusButton: boolean) {
        if (closeOpenMenu === closeThisMenu) closeOpenMenu = undefined;
        open = false;
        focusFirstItem = false;
        if (focusButton) button?.focus();
    }

    function toggle(event: MouseEvent) {
        event.preventDefault();
        event.stopPropagation();
        if (open) {
            close(false);
        } else {
            // A keyboard "click" (Enter, Space) has detail 0: move into the menu, like a native one.
            openMenu(event.detail === 0);
        }
    }

    function onButtonKeyDown(event: KeyboardEvent) {
        if (event.key === "ArrowDown" && !open) {
            event.preventDefault();
            openMenu(true);
        }
    }

    // Tab cycles through the items instead of leaving: Escape is the way out, back to "…".
    function onMenuKeyDown(event: KeyboardEvent) {
        if (event.key !== "Tab") return;
        const list = items();
        if (list.length === 0) return;
        const index = list.indexOf(document.activeElement as HTMLElement);
        list[(index + (event.shiftKey ? -1 : 1) + list.length) % list.length]?.focus();
        event.preventDefault();
        event.stopPropagation();
    }

    $effect(() => {
        if (!open) return;
        const closeOnClickOutside = (event: MouseEvent) => {
            const target = event.target;
            if (target instanceof Node && !button?.contains(target) && !wrapper?.contains(target)) {
                close(false);
            }
        };
        document.addEventListener("click", closeOnClickOutside);
        return () => {
            document.removeEventListener("click", closeOnClickOutside);
            // A menu removed while open (its row scrolled away, its room left) must not stay the open one.
            if (closeOpenMenu === closeThisMenu) closeOpenMenu = undefined;
        };
    });
</script>

<Tooltip text={label}>
    <button
        type="button"
        data-testid={dataTestId}
        data-chat-menu-button
        bind:this={button}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onclick={toggle}
        onkeydown={onButtonKeyDown}
        class="hit-area-lg k-focus-ring {buttonClass} {open ? 'bg-(--k-hover)' : ''}"
    >
        <IconDots aria-hidden="true" font-size={iconSize} />
    </button>
</Tooltip>
{#if open}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
        bind:this={wrapper}
        class="contents"
        onkeydown={onMenuKeyDown}
        onclickcapture={(event) => {
            if (event.target instanceof Element && event.target.closest('[role="menuitem"]')) close(false);
        }}
    >
        <MenuSurface
            anchor={button}
            placement="bottom-end"
            offsetPx={6}
            autoFocus={focusFirstItem}
            ariaLabel={label}
            onclose={() => close(false)}
            class="min-w-44 {menuClass}"
        >
            {@render children()}
        </MenuSurface>
    </div>
{/if}
