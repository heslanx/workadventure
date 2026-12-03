<script lang="ts">
    import { onDestroy, onMount } from "svelte";
    import type { DesktopCapturerSource } from "@workadventure/desktop-api";
    import {
        desktopCapturerSourcePromiseResolve,
        showDesktopCapturerSourcePicker,
    } from "../../Stores/ScreenSharingStore";
    import { LL } from "../../../i18n/i18n-svelte";
    import { focusTrap } from "../../Utils/focusTrap";
    import Spinner from "../Icons/Spinner.svelte";
    import { getDesktopCapturerSourceKind, type DesktopCapturerSourceKind } from "./DesktopCapturerSourcePickerPolicy";
    import { IconAlertTriangle, IconDeviceDesktop, IconX } from "@wa-icons";

    let desktopCapturerSources: DesktopCapturerSource[] = $state([]);
    let interval: ReturnType<typeof setInterval> | undefined;
    let destroyed = false;
    let selectedKind: DesktopCapturerSourceKind = $state("screen");
    let loading = $state(true);
    let errorMessage: string | undefined = $state(undefined);
    let identifying = $state(false);
    let screenTabButton: HTMLButtonElement | undefined = $state();
    let windowTabButton: HTMLButtonElement | undefined = $state();

    // Older desktop shells don't expose identifyScreens; feature-detect so the affordance only
    // shows where it works.
    const canIdentify = Boolean(window.WAD?.identifyScreens);

    let visibleSources = $derived(
        desktopCapturerSources.filter((source) => getDesktopCapturerSourceKind(source) === selectedKind),
    );

    async function getDesktopCapturerSources() {
        if (!window.WAD?.getDesktopCapturerSources) {
            throw new Error("This component can only be used in a desktop app that lists the sources");
        }
        try {
            errorMessage = undefined;
            const fresh = await window.WAD.getDesktopCapturerSources({
                thumbnailSize: {
                    height: 180,
                    width: 320,
                },
                types: ["screen", "window"],
            });
            if (destroyed) return;
            // Don't clobber a non-empty list with an empty one: Electron's desktopCapturer
            // occasionally returns [] transiently on macOS under load (or when the main process
            // is busy with a concurrent renegotiation). Retain the last known sources; the next
            // 1s poll will refresh them for real if the user really has no sources.
            if (fresh.length > 0 || desktopCapturerSources.length === 0) {
                desktopCapturerSources = fresh;
            }
        } catch (error) {
            if (!destroyed) {
                errorMessage = error instanceof Error ? error.message : $LL.desktop.sourcePicker.loadError();
            }
        } finally {
            if (!destroyed) {
                loading = false;
            }
        }
    }

    onMount(async () => {
        await getDesktopCapturerSources();
        if (destroyed) return;
        interval = setInterval(() => {
            getDesktopCapturerSources().catch((e) => console.error("Error while getting desktop capturer sources", e));
        }, 1000);
    });

    onDestroy(() => {
        destroyed = true;
        if (interval !== undefined) {
            clearInterval(interval);
            interval = undefined;
        }
        // If the picker is torn down while the identify overlays are still up (navigate away / world
        // change), dismiss them — they're always-on-top over every display with no other app-side exit.
        // Harmless after a completed pick: the module already settled, so cancel is a no-op.
        if (identifying) {
            window.WAD?.cancelIdentifyScreens?.();
        }
    });

    function selectDesktopCapturerSource(source: DesktopCapturerSource) {
        if (!desktopCapturerSourcePromiseResolve) {
            throw new Error("desktopCapturerSourcePromiseResolve is not defined");
        }
        desktopCapturerSourcePromiseResolve(source);
        close();
    }

    function cancel() {
        if (!desktopCapturerSourcePromiseResolve) {
            throw new Error("desktopCapturerSourcePromiseResolve is not defined");
        }
        desktopCapturerSourcePromiseResolve(null);
        close();
    }

    // "Identify screens": each physical display gets a big-numbered, click-to-share overlay (in the
    // main process). Clicking one resolves that screen source — reusing the same resolve path as a
    // thumbnail click, so the display_id flows through to the meeting bar unchanged. Escape
    // resolves null: leave the picker open.
    async function identifyScreensByClick() {
        // Re-entry is prevented by the button's `disabled={identifying}`, so the guard doesn't read
        // `identifying` (that read/await/write chain trips require-atomic-updates).
        if (!window.WAD?.identifyScreens || !desktopCapturerSourcePromiseResolve) {
            return;
        }
        identifying = true;
        try {
            const source = await window.WAD.identifyScreens();
            if (!destroyed && source) {
                desktopCapturerSourcePromiseResolve(source);
                close();
            }
        } catch (error) {
            if (!destroyed) {
                errorMessage = error instanceof Error ? error.message : $LL.desktop.sourcePicker.identifyError();
            }
        } finally {
            if (!destroyed) {
                identifying = false;
            }
        }
    }

    function close() {
        $showDesktopCapturerSourcePicker = false;
    }

    function selectKind(kind: DesktopCapturerSourceKind) {
        selectedKind = kind;
    }

    function retryLoadSources() {
        loading = true;
        getDesktopCapturerSources().catch((e) => console.error("Error while retrying desktop capturer sources", e));
    }

    function onTabKeydown(event: KeyboardEvent) {
        let nextKind: DesktopCapturerSourceKind | undefined;
        switch (event.key) {
            case "ArrowLeft":
            case "ArrowRight":
                nextKind = selectedKind === "screen" ? "window" : "screen";
                break;
            case "Home":
                nextKind = "screen";
                break;
            case "End":
                nextKind = "window";
                break;
            default:
                return;
        }
        event.preventDefault();
        selectedKind = nextKind;
        (nextKind === "screen" ? screenTabButton : windowTabButton)?.focus();
    }

    function stopPropagation(event: Event) {
        event.stopPropagation();
    }

    // Escape cancels the picker like the Cancel button; other keys stay inside the dialog (not sent to the game).
    function onDialogKeydown(event: KeyboardEvent) {
        event.stopPropagation();
        if (event.key === "Escape") {
            event.preventDefault();
            cancel();
        }
    }
</script>

<div class="source-picker-backdrop" role="presentation" onclick={cancel}>
    <div
        class="source-picker k-chrome"
        role="dialog"
        aria-modal="true"
        aria-labelledby="desktop-source-picker-title"
        tabindex="-1"
        use:focusTrap
        onclick={stopPropagation}
        onkeydown={onDialogKeydown}
    >
        <header class="source-picker-header">
            <div>
                <h2 id="desktop-source-picker-title">{$LL.desktop.sourcePicker.title()}</h2>
                <p>{$LL.desktop.sourcePicker.subtitle()}</p>
            </div>
            <button
                type="button"
                class="close-button hit-area-lg"
                aria-label={$LL.desktop.sourcePicker.close()}
                title={$LL.desktop.sourcePicker.close()}
                onclick={cancel}
            >
                <IconX font-size="18" aria-hidden="true" />
            </button>
        </header>

        <div class="source-picker-tabs" role="tablist" aria-label={$LL.desktop.sourcePicker.sourceType()}>
            <button
                bind:this={screenTabButton}
                id="source-picker-tab-screen"
                type="button"
                role="tab"
                aria-selected={selectedKind === "screen"}
                aria-controls="source-picker-panel"
                tabindex={selectedKind === "screen" ? 0 : -1}
                class:active={selectedKind === "screen"}
                onclick={() => selectKind("screen")}
                onkeydown={onTabKeydown}
            >
                {$LL.desktop.sourcePicker.screens()}
            </button>
            <button
                bind:this={windowTabButton}
                id="source-picker-tab-window"
                type="button"
                role="tab"
                aria-selected={selectedKind === "window"}
                aria-controls="source-picker-panel"
                tabindex={selectedKind === "window" ? 0 : -1}
                class:active={selectedKind === "window"}
                onclick={() => selectKind("window")}
                onkeydown={onTabKeydown}
            >
                {$LL.desktop.sourcePicker.windows()}
            </button>
        </div>

        <div
            id="source-picker-panel"
            class="source-picker-body k-scroll-y"
            role="tabpanel"
            aria-labelledby="source-picker-tab-{selectedKind}"
        >
            {#if loading}
                <div class="source-picker-state" role="status" aria-live="polite">
                    <Spinner size="lg" />
                    <span>{$LL.desktop.sourcePicker.loading()}</span>
                </div>
            {:else if errorMessage}
                <div class="source-picker-state error" role="alert">
                    <IconAlertTriangle font-size="24" aria-hidden="true" />
                    <span>{errorMessage}</span>
                    <button type="button" class="secondary-button" onclick={retryLoadSources}>
                        {$LL.woka.retry()}
                    </button>
                </div>
            {:else if visibleSources.length === 0}
                <div class="source-picker-state" role="status">
                    <IconDeviceDesktop font-size="28" aria-hidden="true" />
                    <span>{$LL.desktop.sourcePicker.empty()}</span>
                </div>
            {:else}
                <div class="source-grid">
                    {#each visibleSources as source (source.id)}
                        <button type="button" class="source-tile" onclick={() => selectDesktopCapturerSource(source)}>
                            <span class="source-thumbnail">
                                <img src={source.thumbnailURL} alt="" draggable="false" />
                            </span>
                            <span class="source-name" title={source.name}>{source.name}</span>
                        </button>
                    {/each}
                </div>
            {/if}
        </div>

        <footer class="source-picker-footer">
            {#if selectedKind === "screen" && canIdentify}
                <button
                    type="button"
                    class="secondary-button identify-button"
                    onclick={identifyScreensByClick}
                    disabled={identifying}
                    aria-busy={identifying || undefined}
                >
                    {identifying ? $LL.desktop.sourcePicker.identifying() : $LL.desktop.sourcePicker.identify()}
                </button>
            {:else}
                <span></span>
            {/if}
            <button type="button" class="secondary-button" onclick={cancel}>{$LL.desktop.sourcePicker.cancel()}</button>
        </footer>
    </div>
</div>

<style>
    .source-picker-backdrop {
        position: absolute;
        inset: 0;
        z-index: var(--k-z-dialog);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px;
        pointer-events: auto;
        background: var(--k-scrim);
    }

    .source-picker {
        display: flex;
        flex-direction: column;
        width: min(1040px, 100%);
        max-height: min(760px, calc(100vh - 32px));
        overflow: hidden;
        color: var(--k-fg);
        background: var(--k-chrome);
        border: 1px solid var(--k-chrome-border);
        border-radius: var(--k-radius-surface);
        box-shadow: var(--k-chrome-shadow);
    }

    .source-picker-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 16px;
        padding: 20px 24px 14px;
        border-bottom: 1px solid var(--k-border-subtle);

        h2 {
            margin: 0 0 6px;
            font-family: var(--font-main, Urbanist, system-ui, sans-serif);
            font-size: var(--k-text-title);
            font-weight: 700;
            line-height: var(--k-leading-title);
            letter-spacing: 0;
        }

        p {
            margin: 0;
            color: var(--k-fg-2);
            font-size: var(--k-text-body);
            line-height: var(--k-leading-body);
        }
    }

    .close-button,
    .secondary-button,
    .source-picker-tabs button,
    .source-tile {
        font: inherit;
        cursor: pointer;
    }

    .close-button:focus-visible,
    .secondary-button:focus-visible,
    .source-picker-tabs button:focus-visible,
    .source-tile:focus-visible {
        outline: var(--k-focus);
        outline-offset: var(--k-focus-offset);
    }

    .close-button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: var(--k-size-control-sm);
        height: var(--k-size-control-sm);
        flex: none;
        color: var(--k-fg-2);
        background: var(--k-elevated);
        border: 1px solid var(--k-border-subtle);
        border-radius: var(--k-radius-control);
        transition:
            background-color var(--k-dur-fast) var(--k-ease-out-expo),
            color var(--k-dur-fast) var(--k-ease-out-expo);
    }

    .source-picker-tabs {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        padding: 14px 24px 0;
    }

    .source-picker-tabs button {
        min-width: 112px;
        min-height: var(--k-hit-min);
        padding: 8px 16px;
        color: var(--k-fg-2);
        background: var(--k-well);
        border: 1px solid var(--k-border-subtle);
        border-radius: var(--k-radius-control);
        font-size: var(--k-text-body);
        font-weight: 600;
        transition:
            background-color var(--k-dur-fast) var(--k-ease-out-expo),
            color var(--k-dur-fast) var(--k-ease-out-expo),
            border-color var(--k-dur-fast) var(--k-ease-out-expo);
    }

    .source-picker-tabs button.active {
        color: var(--k-on-accent);
        background: var(--k-accent);
        border-color: var(--k-accent);
    }

    .source-picker-body {
        min-height: 280px;
        padding: 18px 24px 24px;
        overscroll-behavior: contain;
    }

    .source-picker-state {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 12px;
        min-height: 260px;
        text-align: center;
        color: var(--k-fg-2);
        font-size: var(--k-text-body);
    }

    .source-picker-state.error {
        color: var(--k-danger-text);
    }

    .source-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
        gap: 14px;
    }

    .source-tile {
        display: flex;
        min-width: 0;
        flex-direction: column;
        gap: 10px;
        padding: 10px;
        color: var(--k-fg);
        text-align: left;
        background: var(--k-elevated);
        border: 1px solid var(--k-border-subtle);
        border-radius: var(--k-radius-menu);
        transition:
            background-color var(--k-dur-fast) var(--k-ease-out-expo),
            border-color var(--k-dur-fast) var(--k-ease-out-expo);
    }

    .source-tile:focus-visible {
        background: var(--k-hover);
        border-color: var(--k-accent);
    }

    .source-thumbnail {
        display: grid;
        width: 100%;
        aspect-ratio: 16 / 9;
        overflow: hidden;
        place-items: center;
        background: var(--k-page);
        border-radius: var(--k-radius-inner);
    }

    .source-thumbnail img {
        width: 100%;
        height: 100%;
        object-fit: contain;
    }

    .source-name {
        min-width: 0;
        overflow: hidden;
        color: var(--k-fg);
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: var(--k-text-body);
        font-weight: 600;
    }

    .source-picker-footer {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        align-items: center;
        justify-content: space-between;
        padding: 14px 24px 20px;
        border-top: 1px solid var(--k-border-subtle);
    }

    .secondary-button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-height: var(--k-hit-min);
        padding: 8px 16px;
        color: var(--k-fg);
        background: var(--k-elevated);
        border: 1px solid var(--k-border-strong);
        border-radius: var(--k-radius-control);
        font-size: var(--k-text-body);
        font-weight: 600;
        transition:
            background-color var(--k-dur-fast) var(--k-ease-out-expo),
            border-color var(--k-dur-fast) var(--k-ease-out-expo);
    }

    .identify-button {
        color: var(--k-on-accent);
        background: var(--k-accent);
        border-color: transparent;
    }

    .identify-button:disabled {
        cursor: not-allowed;
        opacity: var(--k-disabled-opacity);
    }

    @media (hover: hover) {
        .close-button:hover,
        .secondary-button:hover,
        .source-picker-tabs button:hover:not(.active) {
            background: var(--k-hover);
            color: var(--k-fg);
        }

        .source-picker-tabs button.active:hover {
            background: var(--k-accent-hover);
            color: var(--k-on-accent);
        }

        .source-tile:hover {
            background: var(--k-hover);
            border-color: var(--k-accent);
        }

        .identify-button:hover:not(:disabled) {
            background: var(--k-accent-hover);
        }
    }

    @media (prefers-reduced-motion: reduce) {
        .close-button,
        .secondary-button,
        .source-picker-tabs button,
        .source-tile {
            transition: none;
        }
    }
</style>
