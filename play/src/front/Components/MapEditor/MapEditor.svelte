<script lang="ts">
    import { fly } from "svelte/transition";
    import { onMount } from "svelte";
    import LL from "../../../i18n/i18n-svelte";
    import { recoveryAlert } from "../../Phaser/Game/MapEditor/MapEditorRecovery";
    import { EditorToolName } from "../../Phaser/Game/MapEditor/MapEditorModeManager";
    import { mapEditorSelectedToolStore, mapEditorVisibilityStore } from "../../Stores/MapEditorStore";
    import Explorer from "../Exploration/Explorer.svelte";

    import { windowSize } from "../../Stores/CoWebsiteStore";

    import { blocker } from "../../Utils/screenBlocker";
    import AreaEditor from "./AreaEditor/AreaEditor.svelte";
    import EntityEditor from "./EntityEditor/EntityEditor.svelte";
    import MapEditorSideBar from "./MapEditorSideBar.svelte";
    import TrashEditor from "./TrashEditor.svelte";
    import ConfigureMyRoom from "./WAMSettingsEditor.svelte";
    import MapEditorResizeHandle from "./MapEditorResizeHandle.svelte";
    import { mapEditorSideBarWidthStore } from "./MapEditorSideBarWidthStore";

    let mapEditor: HTMLElement;

    let mapEditorSideBarWidth = $derived(
        $mapEditorVisibilityStore && $mapEditorSelectedToolStore !== EditorToolName.WAMSettingsEditor
            ? $mapEditorSideBarWidthStore
            : 0,
    );

    function downloadDraft() {
        if (!$recoveryAlert) return;
        const url = URL.createObjectURL($recoveryAlert.exportDraft());
        const link = document.createElement("a");
        link.href = url;
        link.download = "map-editor-draft.json";
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function onResize(width: number) {
        mapEditorSideBarWidthStore.set(width);
    }

    $effect(() => {
        mapEditor.style.width = `${mapEditorSideBarWidth}px`;
    });

    onMount(() => {
        const width = Math.min($windowSize.width / 2, Math.max(200, $mapEditorSideBarWidthStore));
        mapEditor.style.width = `${width}px`;
    });
</script>

{#if $recoveryAlert}
    <aside
        role="alert"
        class="fixed top-4 end-4 z-[2500] max-h-[50vh] max-w-[90vw] overflow-auto rounded bg-contrast p-4 pointer-events-auto"
    >
        <p class="whitespace-pre-wrap break-words">{$recoveryAlert.reason}</p>
        {#if $recoveryAlert.storageError}
            <p>{$LL.mapEditor.map.draftStorageError()} {$recoveryAlert.storageError}</p>
        {:else}
            <p>
                {$LL.mapEditor.map[
                    $recoveryAlert.category === "permission"
                        ? "draftPermission"
                        : $recoveryAlert.autoRetry
                          ? "draftTransient"
                          : "draftSaved"
                ]()}
            </p>
        {/if}
        {#if $recoveryAlert.category === "permission" || $recoveryAlert.storageError}
            <button onclick={downloadDraft}>{$LL.mapEditor.map.draftExport()}</button>
            {#if $recoveryAlert.category === "permission"}
                <button onclick={$recoveryAlert.dismiss}>{$LL.mapEditor.map.draftDismiss()}</button>
            {:else}
                <button onclick={$recoveryAlert.discard}>{$LL.mapEditor.map.draftDiscard()}</button>
            {/if}
        {:else}
            <button disabled={$recoveryAlert.retrying} onclick={$recoveryAlert.retry}
                >{$LL.mapEditor.map.draftRetry()}</button
            >
            <button disabled={$recoveryAlert.retrying} onclick={$recoveryAlert.discard}
                >{$LL.mapEditor.map.draftDiscard()}</button
            >
        {/if}
    </aside>
{/if}

{#if $mapEditorSelectedToolStore === EditorToolName.WAMSettingsEditor}
    <ConfigureMyRoom />
{/if}
<div
    id="map-editor-container"
    class="z-[500] flex flex-row items-start justify-end gap-4 absolute h-full max-w-full md:max-w-[calc(100%-18px)] top-0 end-0 pointer-events-none"
>
    <div
        in:fly={{ x: 100, duration: 250, delay: 300 }}
        out:fly={{ x: 100, duration: 200, delay: 100 }}
        class="hidden md:block"
        class:!block={$mapEditorVisibilityStore == false}
    >
        <MapEditorSideBar />
    </div>
    <div
        id="map-editor-right"
        bind:this={mapEditor}
        {@attach blocker}
        class={`map-editor relative h-dvh max-w-full md:max-w-[calc(100%-64px)] pointer-events-auto ${$mapEditorSelectedToolStore}`}
    >
        {#if $mapEditorVisibilityStore && $mapEditorSelectedToolStore !== EditorToolName.WAMSettingsEditor}
            <div class="absolute h-dvh -start-0.5 top-0 flex flex-col z-[2000]">
                <MapEditorResizeHandle
                    minWidth={200}
                    maxWidth={$windowSize.width / 1.5}
                    currentWidth={$mapEditorSideBarWidthStore}
                    onResize={(width) => onResize(width)}
                />
            </div>
            <div
                class="sidebar h-dvh bg-contrast/80 backdrop-blur-md p-2 md:p-4"
                in:fly={{ x: 100, duration: 200, delay: 200 }}
                out:fly={{ x: 100, duration: 200 }}
            >
                {#if $mapEditorSelectedToolStore === EditorToolName.TrashEditor}
                    <TrashEditor />
                {/if}
                {#if $mapEditorSelectedToolStore === EditorToolName.EntityEditor}
                    <EntityEditor />
                {/if}
                {#if $mapEditorSelectedToolStore === EditorToolName.AreaEditor}
                    <AreaEditor />
                {/if}
                {#if $mapEditorSelectedToolStore === EditorToolName.ExploreTheRoom}
                    <Explorer />
                {/if}
            </div>
        {/if}
    </div>
</div>

<style>
    .map-editor {
        top: 0;
        inset-inline-end: 0;
        width: fit-content;
        z-index: 1999;
        pointer-events: auto;
        color: whitesmoke;

        &.WAMSettingsEditor {
            width: 80% !important;
            inset-inline-start: 10%;
            height: 0 !important;
        }

        .sidebar {
            position: relative !important;
            display: flex;
            flex-direction: column;
            gap: 10px;
        }
    }
</style>
