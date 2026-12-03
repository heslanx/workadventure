<script lang="ts">
    import type { Component } from "svelte";
    import { onDestroy, onMount } from "svelte";
    import { focusTrap } from "../../Utils/focusTrap";
    import { surface } from "../../Utils/surfaceTransition";
    import { LL } from "../../../i18n/i18n-svelte";
    import { gameManager } from "../../Phaser/Game/GameManager";
    import { EditorToolName } from "../../Phaser/Game/MapEditor/MapEditorModeManager";
    import {
        mapEditorWamSettingsEditorToolCurrentMenuItemStore,
        WAM_SETTINGS_EDITOR_TOOL_MENU_ITEM,
    } from "../../Stores/MapEditorStore";
    import { userIsAdminStore, userIsEditorStore } from "../../Stores/GameStore";
    import ButtonClose from "../Input/ButtonClose.svelte";
    import Button from "../UI/Button.svelte";
    import Megaphone from "./ConfigureMyRoom/Megaphone.svelte";
    import RecordingSettings from "./ConfigureMyRoom/RecordingSettings.svelte";
    import RoomSettings from "./ConfigureMyRoom/RoomSettings.svelte";

    import { IconChevronRight } from "@wa-icons";

    const uid = $props.id();
    const titleId = `wam-settings-title-${uid}`;
    const panelId = `wam-settings-panel-${uid}`;

    let isVisible: boolean = $state(false);
    let tabElements: Partial<Record<WAM_SETTINGS_EDITOR_TOOL_MENU_ITEM, HTMLButtonElement>> = $state({});

    let availableMenuItems = $derived.by(() => {
        const items: { id: WAM_SETTINGS_EDITOR_TOOL_MENU_ITEM; label: string }[] = [];
        if ($userIsAdminStore) {
            items.push({
                id: WAM_SETTINGS_EDITOR_TOOL_MENU_ITEM.RoomSettings,
                label: $LL.mapEditor.settings.room.title(),
            });
        }
        items.push({
            id: WAM_SETTINGS_EDITOR_TOOL_MENU_ITEM.Megaphone,
            label: $LL.mapEditor.settings.megaphone.title(),
        });
        if ($userIsEditorStore || $userIsAdminStore) {
            items.push({
                id: WAM_SETTINGS_EDITOR_TOOL_MENU_ITEM.Recording,
                label: $LL.mapEditor.settings.recording.title(),
            });
        }
        return items;
    });

    onMount(() => {
        isVisible = true;
        if ($userIsAdminStore) {
            mapEditorWamSettingsEditorToolCurrentMenuItemStore.set(WAM_SETTINGS_EDITOR_TOOL_MENU_ITEM.RoomSettings);
        } else if ($userIsEditorStore) {
            mapEditorWamSettingsEditorToolCurrentMenuItemStore.set(WAM_SETTINGS_EDITOR_TOOL_MENU_ITEM.Recording);
        } else {
            mapEditorWamSettingsEditorToolCurrentMenuItemStore.set(WAM_SETTINGS_EDITOR_TOOL_MENU_ITEM.Megaphone);
        }
    });

    onDestroy(() => {
        isVisible = false;
    });

    function getCurrentComponent(): Component {
        switch ($mapEditorWamSettingsEditorToolCurrentMenuItemStore) {
            case WAM_SETTINGS_EDITOR_TOOL_MENU_ITEM.Megaphone: {
                return Megaphone;
            }
            case WAM_SETTINGS_EDITOR_TOOL_MENU_ITEM.Recording: {
                return RecordingSettings;
            }
            case WAM_SETTINGS_EDITOR_TOOL_MENU_ITEM.RoomSettings: {
                return RoomSettings;
            }
            default: {
                return RoomSettings; // Default appropriate component.
            }
        }
    }

    function selectMenuItem(menuItem: WAM_SETTINGS_EDITOR_TOOL_MENU_ITEM) {
        mapEditorWamSettingsEditorToolCurrentMenuItemStore.set(menuItem);
    }

    function handleTabKeydown(event: KeyboardEvent, index: number) {
        if (availableMenuItems.length === 0) return;
        let nextIndex: number | undefined;
        if (event.key === "ArrowDown" || event.key === "ArrowRight") {
            nextIndex = (index + 1) % availableMenuItems.length;
        } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
            nextIndex = (index - 1 + availableMenuItems.length) % availableMenuItems.length;
        } else if (event.key === "Home") {
            nextIndex = 0;
        } else if (event.key === "End") {
            nextIndex = availableMenuItems.length - 1;
        }
        if (nextIndex === undefined) return;
        event.preventDefault();
        const target = availableMenuItems[nextIndex];
        if (!target) return;
        selectMenuItem(target.id);
        tabElements[target.id]?.focus();
    }

    function close() {
        mapEditorWamSettingsEditorToolCurrentMenuItemStore.set(undefined);
        gameManager.getCurrentGameScene().getMapEditorModeManager()?.equipTool(EditorToolName.EntityEditor);
    }

    function onKeyDown(event: KeyboardEvent) {
        if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            close();
        }
    }
</script>

<div
    class="k-scrim z-[700] pointer-events-auto"
    role="presentation"
    onpointerdown={(event) => {
        if (event.target === event.currentTarget) {
            close();
        }
    }}
>
    <div class="k-scrim-dim" aria-hidden="true" transition:surface={{ x: 0, y: 0, scale: 1 }}></div>
    <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabindex="-1"
        use:focusTrap
        onkeydown={onKeyDown}
        class="configure-my-room k-chrome k-dialog max-w-4xl min-h-96 justify-between relative text-(--k-fg)"
        transition:surface
    >
        <div class="absolute top-2 right-2 z-50 close-window {isVisible ? 'visible' : ''}">
            <ButtonClose onclick={close} size="md" />
        </div>
        <div
            class="flex flex-col md:flex-row w-full grow min-h-0 max-h-[75dvh] k-scroll-y overscroll-contain scroll-pt-4"
        >
            <div
                class="menu mx-auto flex flex-col relative w-full md:w-60 shrink-0 p-4 border-b md:border-b-0 md:border-e border-solid border-(--k-border-subtle)"
            >
                <div class="sticky top-0 left-0 w-full">
                    <h3 id={titleId} class="m-0 mb-3 text-lg font-bold text-(--k-fg)">
                        {$LL.mapEditor.sideBar.configureMyRoom()}
                    </h3>
                    <div
                        role="tablist"
                        aria-orientation="vertical"
                        aria-labelledby={titleId}
                        class="flex flex-col gap-1"
                    >
                        {#each availableMenuItems as item, index (item.id)}
                            {@const selected = $mapEditorWamSettingsEditorToolCurrentMenuItemStore === item.id}
                            <button
                                bind:this={tabElements[item.id]}
                                id="{uid}-tab-{item.id}"
                                type="button"
                                role="tab"
                                tabindex={selected ? 0 : -1}
                                aria-selected={selected}
                                aria-controls={panelId}
                                class="k-menu-row k-focus-ring hit-area-lg min-h-11 w-full justify-between {selected
                                    ? 'bg-(--k-elevated) text-(--k-accent)'
                                    : ''}"
                                class:selected
                                onclick={() => selectMenuItem(item.id)}
                                onkeydown={(event) => handleTabKeydown(event, index)}
                            >
                                <span>{item.label}</span>
                                {#if item.id === WAM_SETTINGS_EDITOR_TOOL_MENU_ITEM.RoomSettings}
                                    <IconChevronRight class="size-4 shrink-0" aria-hidden="true" />
                                {/if}
                            </button>
                        {/each}
                    </div>
                </div>
            </div>

            <div
                id={panelId}
                role="tabpanel"
                aria-labelledby={$mapEditorWamSettingsEditorToolCurrentMenuItemStore
                    ? `${uid}-tab-${$mapEditorWamSettingsEditorToolCurrentMenuItemStore}`
                    : undefined}
                class="content flex-1 min-w-0 p-4 space-y-6 k-scroll-y overscroll-contain scroll-pt-4"
            >
                {#if $mapEditorWamSettingsEditorToolCurrentMenuItemStore !== undefined}
                    {@const SvelteComponent = getCurrentComponent()}
                    <SvelteComponent />
                {/if}
            </div>
        </div>

        <div
            class="w-full h-fit flex items-center justify-center p-3 gap-2 bg-(--k-card) border-t border-solid border-(--k-border-subtle) pointer-events-auto"
        >
            <div class="flex flex-row justify-center w-full gap-2">
                <Button
                    variant="light"
                    appearance="border"
                    class="w-full min-h-11 close-window"
                    onclick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        close();
                    }}
                >
                    {$LL.actionbar.close()}
                </Button>
            </div>
        </div>
    </div>
</div>
