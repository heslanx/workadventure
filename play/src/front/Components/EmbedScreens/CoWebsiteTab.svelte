<script lang="ts">
    import { onDestroy } from "svelte";
    import CopyIcon from "../Icons/CopyIcon.svelte";
    import ExternalLinkIcon from "../Icons/ExternalLinkIcon.svelte";
    import XIcon from "../Icons/XIcon.svelte";
    import type { CoWebsite } from "../../WebRtc/CoWebsite/CoWebsite";
    import LoaderIcon from "../Icons/LoaderIcon.svelte";
    import PopUpCopyUrl from "../PopUp/PopUpCopyUrl.svelte";
    import { popupStore } from "../../Stores/PopupStore";
    import { toastStore } from "../../Stores/ToastStoreSingleton";
    import TextToast from "../Toasts/TextToast.svelte";
    import { LL } from "../../../i18n/i18n-svelte";
    import { analyticsClient } from "../../Administration/AnalyticsClient";
    import { scriptUtils } from "../../Api/ScriptUtils";
    import { copyToClipboard } from "../../Utils/copyToClipboard";
    import { IconCheck } from "@wa-icons";

    interface Props {
        coWebsite: CoWebsite;
        isLoading?: boolean;
        active?: boolean;
        tabElement?: HTMLButtonElement;
        onclick?: () => void;
        onkeydown?: (event: KeyboardEvent) => void;
        onclose?: () => void;
        oncopy?: () => void;
    }

    let {
        coWebsite,
        isLoading = false,
        active = false,
        tabElement = $bindable(),
        onclick,
        onkeydown,
        onclose,
        oncopy,
    }: Props = $props();

    let copied = $state(false);
    let copyTimer: ReturnType<typeof setTimeout> | undefined;

    onDestroy(() => clearTimeout(copyTimer));

    function closeTab() {
        onclose?.();
        analyticsClient.closeCowebsite();
    }

    function select() {
        onclick?.();
        analyticsClient.trackAdminEvent("cowebsite.switched");
    }

    /**
     * The URL a human should get: a co-website may hold an embed-only link (Klaxoon's
     * `from=embedded`, Google's embed form), which is not what you want to paste into a
     * browser or hand to a colleague.
     */
    function baseUrl(): string {
        return scriptUtils.getWebsiteUrl(coWebsite.getUrl().toString());
    }

    function scheduleCopiedReset() {
        copyTimer = setTimeout(() => {
            copied = false;
        }, 2000);
    }

    async function copyUrl() {
        const url = baseUrl();
        clearTimeout(copyTimer);
        const result = await copyToClipboard(url);
        if (result.ok) {
            copied = true;
            scheduleCopiedReset();
            analyticsClient.trackAdminEvent("cowebsite.link_copied");
            oncopy?.();
            popupStore.addPopup(PopUpCopyUrl, {}, "popupCopyUrl");
        } else {
            copied = false;
            console.error("Could not copy the co-website URL");
            toastStore.addToast(TextToast, { message: $LL.notification.copyFailed(), theme: "error" });
        }
    }

    function openInNewTab() {
        const url = baseUrl();

        window.open(url, "_blank");
        analyticsClient.trackAdminEvent("cowebsite.opened_in_new_tab");
        if (coWebsite.shouldCloseOnOpenInNewTab()) closeTab();
    }
</script>

<!-- The tab is the select button only: the copy, open and close actions are its siblings, not nested in it. -->
<div
    class="text h-full flex items-center px-2 rounded transition-colors motion-reduce:transition-none hover:stroke-white {active
        ? 'text-contrast bg-white hover:bg-white/90 tab justify-between' // translate-y-2 rounded-b-none for animation but not working inside dropdown
        : 'text-white bg-white/10 hover:bg-white/20 tab'}"
>
    <button
        bind:this={tabElement}
        type="button"
        role="tab"
        aria-selected={active}
        tabindex={active ? 0 : -1}
        class="k-focus-ring flex items-center grow min-w-0 h-full text-start cursor-pointer"
        onclick={select}
        {onkeydown}
    >
        {#if !isLoading}
            <img draggable="false" src={coWebsite.getIcon()} alt="" class="h-6 w-6 bg-black rounded-lg align-middle" />
        {:else}
            <div class="h-6 w-6 animate-pulse rounded-sm {active ? 'bg-contrast/10' : 'bg-white/20'}">
                <LoaderIcon
                    size="24"
                    color1={active ? "stroke-contrast" : "stroke-white"}
                    color2={active ? "stroke-contrast" : "stroke-white"}
                />
            </div>
        {/if}

        <div class="p-2 grow text-ellipsis overflow-hidden">
            <div
                class="bold leading-3 text-ellipsis pb-1 pt-1 max-w-[150px] whitespace-nowrap overflow-hidden {active
                    ? 'fill-white'
                    : ''}"
                title={coWebsite.getTitle()}
            >
                {#if !isLoading}
                    {coWebsite.getTitle()}
                {:else}
                    <div
                        class="w-[100px] h-2 animate-pulse rounded-sm {active ? 'bg-contrast/10' : 'bg-white/20'}"
                    ></div>
                {/if}
            </div>
            {#if !coWebsite.getHideUrl()}
                <div class="text-xxs opacity-85 text-ellipsis max-w-[150px] whitespace-nowrap overflow-hidden">
                    {#if !isLoading}
                        {coWebsite.getUrl()}
                    {:else}
                        <div
                            class="w-[150px] h-1 mt-1 animate-pulse rounded-sm {active
                                ? 'bg-contrast/10'
                                : 'bg-white/20'}"
                        ></div>
                    {/if}
                </div>
            {/if}
        </div>
    </button>

    <div class="flex gap-0.5">
        {#if !coWebsite.getHideUrl()}
            <button
                type="button"
                aria-label={copied ? $LL.konclui.copyAction.copied() : $LL.menu.invite.copy()}
                class="hit-area-lg k-focus-ring k-press group {active
                    ? 'hover:bg-contrast/10'
                    : 'hover:bg-white/10'} transition-colors motion-reduce:transition-none aspect-ratio h-8 w-8 rounded flex items-center justify-center"
                onclick={(event) => {
                    event.stopPropagation();
                    copyUrl().catch((error) => console.error(error));
                }}
            >
                {#if copied}
                    <IconCheck class="size-5 k-icon-pop {active ? 'text-contrast' : 'text-white'}" aria-hidden="true" />
                {:else}
                    <CopyIcon
                        height="h-6"
                        width="w-6"
                        strokeColor={active ? "stroke-contrast" : "stroke-white"}
                        hover={active ? "" : ""}
                    />
                {/if}
            </button>
            <span class="sr-only" role="status" aria-live="polite">
                {copied ? $LL.konclui.copyAction.copied() : ""}
            </span>
        {/if}
        {#if !coWebsite.getHideUrl()}
            <button
                type="button"
                aria-label={$LL.chat.imagePreview.openInNewTab()}
                class="hit-area-lg k-focus-ring k-press group {active
                    ? 'hover:bg-contrast/10'
                    : 'hover:bg-white/10'} transition-colors motion-reduce:transition-none aspect-ratio h-8 w-8 rounded flex items-center justify-center"
                onclick={(event) => {
                    event.stopPropagation();
                    openInNewTab();
                }}
            >
                <ExternalLinkIcon
                    height="h-6"
                    width="w-6"
                    strokeColor={active ? "stroke-contrast" : "stroke-white"}
                    hover={active ? "" : ""}
                />
            </button>
        {/if}
        {#if coWebsite.isClosable() === true}
            <button
                type="button"
                aria-label={$LL.cowebsite.close()}
                class="hit-area-lg k-focus-ring k-press group {active
                    ? 'hover:bg-contrast/10'
                    : 'hover:bg-white/10'} transition-colors motion-reduce:transition-none aspect-ratio h-8 w-8 rounded flex items-center justify-center"
                onclick={(event) => {
                    event.stopPropagation();
                    closeTab();
                }}
            >
                <XIcon
                    height="h-6"
                    width="w-6"
                    strokeColor={active ? "stroke-contrast" : "stroke-white"}
                    hover={active ? "" : ""}
                />
            </button>
        {/if}
    </div>
</div>

<style>
    .tab {
        width: 300px;
    }

    @media (max-width: 768px) {
        .tab {
            width: 220px;
            padding-right: 1.5rem;
        }
    }
</style>
