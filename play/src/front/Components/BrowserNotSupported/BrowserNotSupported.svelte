<script lang="ts">
    import { getBrowserInfo, getBrowserDisplayName } from "../../Utils/BrowserCompatibility";
    import { focusTrap } from "../../Utils/focusTrap";
    import { surface } from "../../Utils/surfaceTransition";
    import { LL } from "../../../i18n/i18n-svelte";
    import Button from "../UI/Button.svelte";

    const uid = $props.id();
    const titleId = `browser-not-supported-title-${uid}`;

    let browserInfo = getBrowserInfo();
    let browserName = getBrowserDisplayName();

    function handleUpdateBrowser() {
        window.open(browserInfo.updateUrl, "_blank", "noopener,noreferrer");
    }

    function handleLeave() {
        // Try to go back, or close the window/tab
        if (window.history.length > 1) {
            window.history.back();
        } else {
            window.close();
        }
    }
</script>

<div class="k-scrim z-[9999] bg-(--k-page)" role="presentation">
    <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabindex="-1"
        use:focusTrap
        transition:surface
        class="k-chrome k-dialog max-w-[600px] text-(--k-fg) z-[10000] k-scroll-y overscroll-contain pointer-events-auto"
    >
        <div class="p-4 sm:p-8 flex flex-col justify-center items-center">
            <div class="flex-row flex items-start w-full justify-between gap-4 mb-4 sm:mb-6">
                <div class="p-2">
                    <h2 id={titleId} class="m-0 text-2xl font-bold text-(--k-fg)">
                        {$LL.warning.browserNotSupported.title()}
                    </h2>
                </div>
                <!-- Note: We don't show close button as user must update or leave -->
            </div>

            <div class="w-full space-y-4">
                <div class="text-center">
                    <p class="text-lg m-0 text-(--k-fg)">
                        {$LL.warning.browserNotSupported.message({ browserName })}
                    </p>
                    <p class="text-sm m-0 mt-1 text-(--k-fg-2)">
                        {$LL.warning.browserNotSupported.description()}
                    </p>
                </div>

                <div class="bg-(--k-elevated) border border-solid border-(--k-border-subtle) rounded-lg p-4 mt-6">
                    <h3 class="font-semibold mb-1 text-(--k-fg)">{$LL.warning.browserNotSupported.whatToDo()}</h3>
                    <ul class="list-disc list-inside text-sm m-0 text-(--k-fg-2)">
                        <li>{$LL.warning.browserNotSupported.option1({ browserName })}</li>
                        <li>{$LL.warning.browserNotSupported.option2()}</li>
                    </ul>
                </div>
            </div>
        </div>

        <div
            class="footer flex flex-wrap flex-row justify-evenly items-center bg-(--k-card) border-t border-solid border-(--k-border-subtle) w-full p-4 gap-3"
        >
            <Button
                variant="secondary"
                class="flex-1 min-h-11"
                onclick={handleUpdateBrowser}
                dataTestId="update-browser-button"
            >
                {$LL.warning.browserNotSupported.updateBrowser()}
            </Button>
            <Button
                variant="light"
                appearance="ghost"
                class="flex-1 min-h-11"
                onclick={handleLeave}
                dataTestId="leave-button"
            >
                {$LL.warning.browserNotSupported.leave()}
            </Button>
        </div>
    </div>
</div>

<style>
    :global(body) {
        overflow: hidden;
    }
</style>
