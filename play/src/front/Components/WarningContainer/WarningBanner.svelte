<script lang="ts">
    import { surface } from "../../Utils/surfaceTransition";
    import { limitMapStore, bannerStore } from "../../Stores/GameStore";
    import { ADMIN_URL } from "../../Enum/EnvironmentVariable";
    import { LL } from "../../../i18n/i18n-svelte";
    import { warningBannerStore } from "../../Stores/MenuStore";
    import Alert from "../UI/Alert.svelte";
    import { IconAlertTriangle } from "@wa-icons";

    /* eslint-disable svelte/no-at-html-tags */

    const registerLink = ADMIN_URL + "/second-step-register";

    function closeBanner() {
        warningBannerStore.set(false);
        bannerStore.set(null);
    }
</script>

<main
    class="warningMain flex justify-center absolute bottom-4 left-4 right-4 pointer-events-auto"
    style="--k-enter-y: 16px;"
    transition:surface
>
    <div class="rounded-lg overflow-hidden">
        {#if $bannerStore != undefined}
            <div id={$bannerStore.id} class="m-0 p-4 flex justify-center items-center relative">
                <div class="relative z-10 text-lg pl-2" style={`color: ${$bannerStore.textColor};`}>
                    {$bannerStore.text}&nbsp;
                    {#if $bannerStore.link}
                        <a
                            class=" underline"
                            style={`color: ${$bannerStore.textColor};`}
                            href={$bannerStore.link.url}
                            target="_blank"
                            rel="noreferrer"
                        >
                            {$bannerStore.link.label}
                        </a>
                    {/if}
                </div>
                <div
                    class="absolute w-full h-full z-0 {$bannerStore.bgColor ? '' : 'bg-contrast/50'}"
                    style={`background-color:${$bannerStore.bgColor};`}
                ></div>
                {#if $bannerStore.closable}
                    <button
                        class="btn btn-ghost relative z-10 ml-4 !py-1"
                        style={`color: ${$bannerStore.bgColor};background:${$bannerStore.textColor};`}
                        onclick={(event) => {
                            event.preventDefault();
                            closeBanner();
                        }}
                    >
                        {$LL.actionbar.understand()}
                    </button>
                {/if}
            </div>
        {:else if $limitMapStore}
            <Alert variant="warning" class="w-full max-w-2xl">
                {#snippet icon()}
                    <IconAlertTriangle font-size={18} />
                {/snippet}
                <span>
                    {$LL.warning.limitMap()} <a href={registerLink} class="underline">{$LL.warning.registerDomain()}</a>
                </span>
            </Alert>
        {:else}
            <Alert variant="warning" title={$LL.warning.title()} class="w-full max-w-2xl">
                {#snippet icon()}
                    <IconAlertTriangle font-size={18} />
                {/snippet}
                <span>{@html $LL.warning.content({ upgradeLink: ADMIN_URL + "/pricing" })}</span>
            </Alert>
        {/if}
    </div>
</main>
