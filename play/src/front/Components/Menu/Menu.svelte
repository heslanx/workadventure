<script lang="ts">
    import { get } from "svelte/store";
    import { onDestroy, onMount } from "svelte";
    import type { Unsubscriber } from "svelte/store";
    import { focusTrap } from "../../Utils/focusTrap";
    import { surface } from "../../Utils/surfaceTransition";
    import type { WorkAdventureComponent } from "../../../types/component";
    import chevronImg from "../images/chevron.svg";
    import type { MenuItem } from "../../Stores/MenuStore";
    import {
        activeSubMenuStore,
        customMenuIframe,
        handleOpenMenuEvent,
        isPreferencesMenu,
        menuVisiblilityStore,
        SubMenusInterface,
        subMenusStore,
    } from "../../Stores/MenuStore";
    import { menuInputFocusStore } from "../../Stores/MenuInputFocusStore";
    import { sendMenuClickedEvent } from "../../Api/Iframe/Ui/MenuItem";
    import { LL } from "../../../i18n/i18n-svelte";
    import { analyticsClient } from "../../Administration/AnalyticsClient";
    import ButtonClose from "../Input/ButtonClose.svelte";
    import SettingsSubMenu from "./SettingsSubMenu.svelte";
    import ProfileSubMenu from "./ProfileSubMenu.svelte";
    import AboutRoomSubMenu from "./AboutRoomSubMenu.svelte";
    import ContactSubMenu from "./ContactSubMenu.svelte";
    import CustomSubMenu from "./CustomSubMenu.svelte";
    import ReportSubMenu from "./ReportSubMenu.svelte";
    import ShortcutSubMenu from "./ShortcutSubMenu.svelte";
    import HelpSubMenu from "./HelpSubMenu.svelte";

    // raw, not $state: this holds one of the objects in subMenusStore and is compared back against
    // them with ===, both here and in the markup. A deep-reactive $state would proxy it, and a proxy
    // never matches the object it wraps - so the active item would stop matching itself: no
    // highlight in the list, and includes() below would decide the open menu had been removed from
    // the store and switch away from it, tearing down whatever it was showing. It is only ever
    // reassigned, never mutated, so there is nothing for the proxy to do anyway.
    let activeSubMenu: MenuItem = $state.raw($subMenusStore[$activeSubMenuStore]);
    let activeComponent: WorkAdventureComponent = $state(ProfileSubMenu);
    let componentProps: { url: string; allowApi: boolean; allow?: string; title?: string } = $state({
        url: "",
        allowApi: false,
        allow: undefined,
        title: undefined,
    });
    let unsubscriberSubMenuStore: Unsubscriber;
    let unsubscriberActiveSubMenuStore: Unsubscriber;

    onMount(() => {
        unsubscriberActiveSubMenuStore = activeSubMenuStore.subscribe((value) => {
            if ($subMenusStore.length >= value - 1) {
                switchMenu($subMenusStore[value]);
            }
        });
        unsubscriberSubMenuStore = subMenusStore.subscribe(() => {
            if (!$subMenusStore.includes(activeSubMenu)) {
                switchMenu($subMenusStore[$activeSubMenuStore]);
            }
        });

        switchMenu($subMenusStore[$activeSubMenuStore]);
    });

    onDestroy(() => {
        menuInputFocusStore.set(false);
        if (unsubscriberSubMenuStore) {
            unsubscriberSubMenuStore();
        }
        if (unsubscriberActiveSubMenuStore) {
            unsubscriberActiveSubMenuStore();
        }
    });

    function switchMenu(menu: MenuItem) {
        if (menu.type === "translated") {
            activeSubMenu = menu;
            activeSubMenuStore.activateByMenuItem(menu);
            switch (menu.key) {
                case SubMenusInterface.profile:
                    activeComponent = ProfileSubMenu;
                    analyticsClient.trackAdminEvent("profile.opened", { source: "menu" });
                    break;
                case SubMenusInterface.settings:
                    activeComponent = SettingsSubMenu;
                    analyticsClient.trackAdminEvent("settings.opened");
                    break;
                case SubMenusInterface.aboutRoom:
                    activeComponent = AboutRoomSubMenu;
                    analyticsClient.trackAdminEvent("menu.credit.opened");
                    break;
                case SubMenusInterface.contact:
                    activeComponent = ContactSubMenu;
                    analyticsClient.trackAdminEvent("menu.contact.opened");
                    break;
                case SubMenusInterface.report:
                    activeComponent = ReportSubMenu;
                    analyticsClient.trackAdminEvent("feedback.opened", { feedbackSource: "external_report_url" });
                    break;
                case SubMenusInterface.shortcuts:
                    activeComponent = ShortcutSubMenu;
                    analyticsClient.trackAdminEvent("menu.shortcuts.opened");
                    break;
                case SubMenusInterface.help:
                    activeComponent = HelpSubMenu;
                    break;
            }
        } else {
            // Save custom menu click for analytics
            analyticsClient.trackAdminEvent("menu.custom.opened", { name: menu.key });

            const customMenu = customMenuIframe.get(menu.key);
            if (customMenu !== undefined) {
                activeSubMenu = menu;
                componentProps = {
                    url: customMenu.url,
                    allowApi: customMenu.allowApi,
                    allow: customMenu.allow,
                    title: menu.label,
                };
                activeComponent = CustomSubMenu;
            } else {
                sendMenuClickedEvent(menu.key);
                menuVisiblilityStore.set(false);
            }
        }
    }

    function closeMenu() {
        activeSubMenuStore.activateByIndex(0);
        menuVisiblilityStore.set(false);
    }

    function onKeyDown(e: KeyboardEvent) {
        if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            closeMenu();
        }
    }

    const uid = $props.id();
    let tabElements: Partial<Record<string, HTMLButtonElement>> = $state({});

    let visibleSubMenus = $derived($subMenusStore.filter((submenu) => get(submenu.visible)));

    function activateMenu(submenu: MenuItem) {
        if (submenu.type === "translated" && isPreferencesMenu(submenu.key)) {
            handleOpenMenuEvent(submenu.key);
        } else {
            switchMenu(submenu);
        }
    }

    function handleTabKeydown(event: KeyboardEvent, index: number) {
        if (visibleSubMenus.length === 0) return;
        let nextIndex: number | undefined;
        if (event.key === "ArrowDown" || event.key === "ArrowRight") {
            nextIndex = (index + 1) % visibleSubMenus.length;
        } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
            nextIndex = (index - 1 + visibleSubMenus.length) % visibleSubMenus.length;
        } else if (event.key === "Home") {
            nextIndex = 0;
        } else if (event.key === "End") {
            nextIndex = visibleSubMenus.length - 1;
        }
        if (nextIndex === undefined) return;
        event.preventDefault();
        const target = visibleSubMenus[nextIndex];
        if (!target) return;
        activateMenu(target);
        tabElements[`${target.key}_${target.type}`]?.focus();
    }

    let subMenuTranslations = $derived(
        $subMenusStore.map((subMenu) => (subMenu.type === "scripting" ? subMenu.label : $LL.menu.sub[subMenu.key]())),
    );

    const SvelteComponent = $derived(activeComponent);
</script>

<svelte:window onkeydown={onKeyDown} />

<!-- TODO HUGO : REMOVE !important -->
<div
    role="dialog"
    aria-modal="true"
    aria-label={$LL.menu.title()}
    tabindex="-1"
    use:focusTrap
    class="h-3/4 top-0 flex-col gap-3 @md/main-layout:flex-row [@media(min-height:953px)]/main-layout:h-3/4 w-11/12 @2xl:max-w-screen-2xl close-window pointer-events-auto absolute flex right-0 left-0 bottom-0 z-[900] m-auto overflow-hidden font-main"
    transition:surface
>
    <div class="flex flex-row items-center gap-2">
        <div
            class="menu-nav-sidebar rounded-lg @md/main-layout:w-[200px] overflow-hidden k-chrome border border-solid border-(--k-border) w-md relative h-full"
        >
            <!--<h2 class="p-8 text-white/10 h-5 tracking-[1rem] mb-8">{$LL.menu.title()}</h2>-->
            <div
                role="tablist"
                aria-label={$LL.menu.title()}
                class="mt-0 mr-16 @md/main-layout:mr-0 flex flex-row @md/main-layout:flex-col w-full @md/main-layout:w-full items-stretch @md/main-layout:items-start overflow-auto h-full @md/main-layout:overflow-auto p-2.5 @md/main-layout:p-3 gap-1"
            >
                {#each visibleSubMenus as submenu, i (`${submenu.key}_${submenu.type}`)}
                    {@const tabKey = `${submenu.key}_${submenu.type}`}
                    {@const isSelected = activeSubMenu === submenu}
                    {@const fullIndex = $subMenusStore.indexOf(submenu)}
                    <div class="flex flex-row items-center justify-center gap-1 w-full group/menu-item relative">
                        <div
                            class="w-full @md/main-layout:h-full h-1 @md/main-layout:w-1 @md/main-layout:top-0 px-1 @md/main-layout:px-0 @md/main-layout:py-1 flex items-center justify-center absolute -bottom-2 @md/main-layout:-left-2"
                        >
                            <div
                                class="h-full w-full bg-secondary rounded-full transition-opacity duration-200 motion-reduce:transition-none z-10 {isSelected
                                    ? 'opacity-100'
                                    : 'opacity-0 group-hover/menu-item:opacity-60'}"
                            ></div>
                        </div>

                        <button
                            bind:this={tabElements[tabKey]}
                            id="{uid}-tab-{tabKey}"
                            type="button"
                            role="tab"
                            aria-selected={isSelected}
                            aria-controls="{uid}-submenu"
                            tabindex={isSelected ? 0 : -1}
                            class="menu-item-container k-focus-ring group flex items-center @md/main-layout:justify-start justify-center h-full min-h-11 py-3 px-2 relative transition-colors motion-reduce:transition-none w-auto @md/main-layout:w-full hover:opacity-100 cursor-pointer rounded-md @md/main-layout:rounded-lg overflow-hidden {isSelected
                                ? 'active opacity-100 bg-(--k-elevated) text-(--k-fg)'
                                : 'text-(--k-fg-2) hover:bg-(--k-hover)'}"
                            onclick={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                                activateMenu(submenu);
                            }}
                            onkeydown={(event) => handleTabKeydown(event, i)}
                        >
                            <span class="menu-item m-0 relative z-10 bold block @md/main-layout:flex text-nowrap">
                                {subMenuTranslations[fullIndex]}
                            </span>
                            <img
                                src={chevronImg}
                                class="hidden @md/main-layout:block absolute right-4 transition-[opacity,transform] motion-reduce:transition-none top-0 bottom-0 m-auto w-4 z-10 {isSelected
                                    ? 'opacity-100'
                                    : 'opacity-40 group-hover:-translate-x-2'}"
                                alt=""
                                draggable="false"
                            />
                        </button>
                    </div>
                {/each}
            </div>
        </div>
        <div class="p-2 rounded-lg k-chrome flex items-center justify-center w-fit @md/main-layout:hidden">
            <ButtonClose onclick={closeMenu} dataTestId="closeMenuBtn" />
        </div>
    </div>
    <div
        class="menu-submenu-container w-full rounded-lg relative h-full k-chrome border border-solid border-(--k-border) overflow-hidden"
    >
        <div
            role="tabpanel"
            id="{uid}-submenu"
            aria-labelledby="{uid}-tab-{activeSubMenu ? `${activeSubMenu.key}_${activeSubMenu.type}` : ''}"
            class="h-full mt-0 text-(--k-fg) rounded-none @md/main-layout:rounded-tl-lg k-scroll-y overscroll-contain"
        >
            <SvelteComponent {...componentProps} />
        </div>
    </div>
    <div class="right-menu-side-bar w-fit h-full @md/main-layout:flex flex-col items-start justify-start hidden">
        <div class="p-2 rounded-lg k-chrome flex items-center justify-center w-fit">
            <ButtonClose onclick={closeMenu} id="closeMenu" dataTestId="closeMenuBtn" />
        </div>
    </div>
</div>

<style>
    .menu-nav-sidebar [role="tablist"]::-webkit-scrollbar {
        display: none;
    }
</style>
