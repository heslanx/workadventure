<script lang="ts">
    import { onMount } from "svelte";
    import { LL } from "../../../i18n/i18n-svelte";
    import { ABSOLUTE_PUSHER_URL } from "../../Enum/ComputedConst";
    import { gameManager } from "../../Phaser/Game/GameManager";
    import { focusTrap } from "../../Utils/focusTrap";
    import { surface } from "../../Utils/surfaceTransition";
    import Skeleton from "../UI/Skeleton.svelte";
    import EmptyState from "../UI/EmptyState.svelte";
    import Spinner from "../Icons/Spinner.svelte";
    import WokaPreview from "./WokaPreview.svelte";
    import WokaImage from "./WokaImage.svelte";
    import { avatarDraft, avatarIds, avatarParts, initialParts } from "./avatarDraft";
    import type { WokaBodyPart, WokaData } from "./WokaTypes";
    import { IconX } from "@wa-icons";

    interface Props {
        close: () => void;
        apply: (ids: string[], data: WokaData) => Promise<void>;
    }
    let { close, apply }: Props = $props();
    let data: WokaData | null = $state(null);
    let draft: Record<string, string> = $state({});
    let partDraft: Record<string, string> = $state({});
    let presetDraft = $state("");
    let mode: "preset" | "parts" = $state("preset");
    let part: WokaBodyPart = $state("body");
    let loading = $state(true);
    let failed = $state(false);
    let saving = $state(false);
    let saveFailed = $state(false);
    let direction = $state(0);
    let parts = $derived($LL.woka.customWoka.parts);
    let partLabels = $derived<Record<WokaBodyPart, string>>({
        body: parts.body(),
        eyes: parts.eyes(),
        hair: parts.hair(),
        clothes: parts.clothes(),
        hat: parts.hat(),
        accessory: parts.accessory(),
    });
    let selections = $derived(mode === "preset" ? { woka: presetDraft } : partDraft);
    const uid = $props.id();
    const saveDisabledReasonId = `avatar-save-disabled-${uid}`;
    let saveDisabledReason = $derived(
        loading ? $LL.a11y.compLoading() : failed ? $LL.woka.loadError() : saving ? $LL.a11y.compLoading() : undefined,
    );

    function textureUrl(url: string): string {
        return /^https?:\/\//.test(url) ? url : `${ABSOLUTE_PUSHER_URL}${url}`;
    }
    async function load() {
        loading = true;
        failed = false;
        try {
            data = await gameManager.loadWokaData();
            draft = avatarDraft(data, gameManager.getCharacterTextureIds() ?? []);
            mode = draft.woka ? "preset" : "parts";
            presetDraft =
                draft.woka ?? data.woka?.collections.flatMap((collection) => collection.textures)[0]?.id ?? "";
            partDraft = draft.woka ? initialParts(data) : draft;
        } catch (error) {
            console.error("Could not load avatars", error);
            failed = true;
        } finally {
            loading = false;
        }
    }
    function randomize() {
        if (!data) return;
        const choose = (ids: string[]) => ids[Math.floor(Math.random() * ids.length)];
        if (mode === "preset") {
            const ids = data.woka.collections.flatMap((collection) => collection.textures.map((texture) => texture.id));
            presetDraft = choose(ids) ?? presetDraft;
        } else {
            const next = { ...partDraft };
            for (const item of avatarParts) {
                const ids =
                    data[item]?.collections.flatMap((collection) => collection.textures.map((texture) => texture.id)) ??
                    [];
                const selected = choose(ids);
                if (selected) next[item] = selected;
            }
            partDraft = next;
        }
    }
    function finishSaving() {
        saving = false;
    }
    async function save() {
        if (!data || saving) return;
        const ids = avatarIds(selections);
        if (!ids.length) {
            saveFailed = true;
            return;
        }
        saving = true;
        saveFailed = false;
        try {
            await apply(ids, data);
            close();
        } catch (error) {
            console.error("Could not save avatar", error);
            saveFailed = true;
        } finally {
            finishSaving();
        }
    }
    function requestClose() {
        if (!saving) close();
    }
    function keydown(event: KeyboardEvent) {
        if (event.key === "Escape" && !saving) {
            event.preventDefault();
            requestClose();
        }
    }
    onMount(() => {
        load().catch((error) => console.error("Could not load avatars", error));
    });
</script>

<svelte:window onkeydown={keydown} />
<div class="k-scrim z-[2100]" role="presentation">
    <div class="k-scrim-dim" aria-hidden="true" transition:surface={{ x: 0, y: 0, scale: 1 }}></div>
    <div
        role="dialog"
        aria-modal="true"
        aria-label={$LL.woka.selectWoka.title()}
        data-testid="avatar-editor"
        tabindex="-1"
        use:focusTrap
        transition:surface
        class="block-user-action k-chrome k-dialog max-h-[min(90dvh,760px)] max-w-4xl border border-solid border-(--k-border) bg-(--k-card) text-(--k-fg)"
    >
        <header
            class="flex items-center justify-between gap-4 border-b border-solid border-(--k-border) px-4 py-3 sm:px-6 sm:py-4"
        >
            <h2 class="m-0 text-xl font-bold text-(--k-fg)">{$LL.woka.selectWoka.title()}</h2>
            <button
                type="button"
                class="k-control k-focus-ring hit-area-lg rounded-full"
                aria-label={$LL.konclui.preferences.close()}
                aria-disabled={saving || undefined}
                onclick={requestClose}
            >
                <IconX class="size-5" aria-hidden="true" />
            </button>
        </header>
        {#if loading}
            <div class="flex flex-col gap-4 p-4 sm:p-6" role="status" aria-busy="true" data-testid="avatar-skeleton">
                <span class="sr-only">{$LL.a11y.compLoading()}</span>
                <div class="flex flex-col gap-5 sm:flex-row">
                    <Skeleton variant="rect" width="140px" height="180px" class="shrink-0" />
                    <div class="flex flex-1 flex-col gap-3">
                        <Skeleton variant="text" lines={3} />
                        <div class="flex flex-wrap gap-2">
                            {#each [0, 1, 2, 3, 4, 5] as index (index)}
                                <Skeleton variant="rect" width="64px" height="64px" />
                            {/each}
                        </div>
                    </div>
                </div>
            </div>
        {:else if failed}
            <div class="p-6">
                <EmptyState role="alert" title={$LL.woka.loadError()}>
                    {#snippet action()}
                        <button
                            type="button"
                            class="k-button k-press k-focus-ring"
                            data-variant="secondary"
                            onclick={load}
                        >
                            {$LL.woka.retry()}
                        </button>
                    {/snippet}
                </EmptyState>
            </div>
        {:else if data}
            <div
                class="k-scroll-y overscroll-contain flex min-h-0 flex-1 flex-col gap-5 p-4 sm:p-6 sm:flex-row"
                inert={saving}
            >
                <div class="flex shrink-0 items-center justify-center self-start">
                    <WokaPreview
                        selectedTextures={selections}
                        wokaData={data}
                        getTextureUrl={textureUrl}
                        onrotate={(value) => (direction = value)}
                    />
                </div>
                <div class="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
                    <div class="flex flex-wrap gap-2" role="group" aria-label={$LL.woka.selectWoka.title()}>
                        <button
                            type="button"
                            class="k-button k-press k-focus-ring rounded-full border border-solid px-4 py-2 {mode ===
                            'preset'
                                ? 'border-(--k-accent) bg-(--k-hover) font-semibold'
                                : 'border-(--k-border)'}"
                            data-shape="pill"
                            data-testid="avatar-presets"
                            aria-pressed={mode === "preset"}
                            onclick={() => (mode = "preset")}
                        >
                            {$LL.woka.selectWoka.title()}
                        </button>
                        <button
                            type="button"
                            class="k-button k-press k-focus-ring rounded-full border border-solid px-4 py-2 {mode ===
                            'parts'
                                ? 'border-(--k-accent) bg-(--k-hover) font-semibold'
                                : 'border-(--k-border)'}"
                            data-shape="pill"
                            data-testid="avatar-parts"
                            aria-pressed={mode === "parts"}
                            onclick={() => (mode = "parts")}
                        >
                            {$LL.woka.customWoka.title()}
                        </button>
                    </div>
                    <button
                        type="button"
                        class="k-button k-press k-focus-ring self-start rounded-full border border-solid border-(--k-border) px-4 py-2"
                        data-shape="pill"
                        onclick={randomize}
                    >
                        {$LL.woka.customWoka.randomize()}
                    </button>
                    {#if mode === "parts"}
                        <div class="flex flex-wrap gap-2" role="group" aria-label={$LL.woka.customWoka.title()}>
                            {#each avatarParts as item (item)}
                                <button
                                    type="button"
                                    class="k-button k-press k-focus-ring rounded-full border border-solid px-3 py-2 {part ===
                                    item
                                        ? 'border-(--k-accent) bg-(--k-hover) font-semibold'
                                        : 'border-(--k-border)'}"
                                    data-shape="pill"
                                    aria-pressed={part === item}
                                    onclick={() => (part = item)}
                                >
                                    {partLabels[item]}
                                </button>
                            {/each}
                        </div>
                    {/if}
                    <div class="k-scroll-y overscroll-contain min-h-0 flex-1">
                        {#if mode === "parts" && part !== "body"}
                            <button
                                type="button"
                                class="k-button k-press k-focus-ring rounded-(--k-radius-menu) border-2 border-solid px-4 py-3 {partDraft[
                                    part
                                ]
                                    ? 'border-(--k-border)'
                                    : 'border-(--k-accent) bg-(--k-hover)'}"
                                aria-pressed={!partDraft[part]}
                                onclick={() => {
                                    const next = { ...partDraft };
                                    delete next[part];
                                    partDraft = next;
                                }}
                            >
                                {$LL.menu.shortcuts.edit.none()}
                            </button>
                        {/if}
                        {#each (mode === "preset" ? data.woka?.collections : data[part]?.collections) ?? [] as collection (collection.name)}
                            <h3 class="mb-2 mt-4 text-sm font-semibold text-(--k-fg-muted)">{collection.name}</h3>
                            <div class="flex flex-wrap gap-2">
                                {#each collection.textures as texture (texture.id)}
                                    {@const selected =
                                        mode === "preset" ? presetDraft === texture.id : partDraft[part] === texture.id}
                                    <button
                                        type="button"
                                        aria-label={texture.name}
                                        data-testid="avatar-texture"
                                        data-texture-id={texture.id}
                                        aria-pressed={selected}
                                        class="k-focus-ring k-press min-h-11 min-w-11 rounded-(--k-radius-menu) border-2 border-solid p-1 cursor-pointer {selected
                                            ? 'border-(--k-accent) bg-(--k-hover)'
                                            : 'border-transparent bg-(--k-elevated)'}"
                                        onclick={() => {
                                            if (mode === "preset") presetDraft = texture.id;
                                            else partDraft = { ...partDraft, [part]: texture.id };
                                        }}
                                    >
                                        <WokaImage
                                            selectedTextures={{ [mode === "preset" ? "woka" : part]: texture.id }}
                                            wokaData={data}
                                            getTextureUrl={textureUrl}
                                            {direction}
                                        />
                                    </button>
                                {/each}
                            </div>
                        {/each}
                    </div>
                </div>
            </div>
        {/if}
        {#if saveFailed}<p role="alert" class="px-6 text-(--k-danger-text)">{$LL.woka.customWoka.saveError()}</p>{/if}
        <footer class="flex flex-wrap items-center justify-end gap-3 border-t border-solid border-(--k-border) p-4">
            {#if saveDisabledReason}
                <p id={saveDisabledReasonId} class="m-0 me-auto text-xs text-(--k-fg-muted)">{saveDisabledReason}</p>
            {/if}
            <button
                type="button"
                class="k-button k-press k-focus-ring rounded-full border border-solid border-(--k-border-strong) px-5 py-3"
                data-shape="pill"
                onclick={requestClose}
                aria-disabled={saving || undefined}
            >
                {$LL.actionbar.cancel()}
            </button>
            <button
                type="button"
                class="k-button k-press k-focus-ring rounded-full bg-(--k-accent) px-5 py-3 font-semibold text-(--k-on-accent)"
                data-shape="pill"
                data-variant="primary"
                aria-disabled={loading || failed || saving || undefined}
                aria-busy={saving || undefined}
                aria-describedby={saveDisabledReason ? saveDisabledReasonId : undefined}
                data-testid="avatar-save"
                onclick={save}
            >
                {#if saving}
                    <Spinner size="sm" />
                {/if}
                {$LL.chat.roomPanel.settings.save()}
            </button>
        </footer>
    </div>
</div>
