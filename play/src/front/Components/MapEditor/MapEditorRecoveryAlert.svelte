<script lang="ts">
    import LL from "../../../i18n/i18n-svelte";
    import { recoveryAlert } from "../../Phaser/Game/MapEditor/MapEditorRecovery";
    import Button from "../UI/Button.svelte";

    function downloadDraft() {
        if (!$recoveryAlert) return;
        const url = URL.createObjectURL($recoveryAlert.exportDraft());
        const link = document.createElement("a");
        link.href = url;
        link.download = "map-editor-draft.json";
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
</script>

{#if $recoveryAlert}
    <aside
        role="alert"
        class="fixed top-4 end-4 z-[2500] max-h-[50vh] max-w-[90vw] overflow-auto rounded bg-contrast/95 text-white border border-white/15 shadow-lg p-4 pointer-events-auto"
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
        <div class="flex flex-wrap gap-2 mt-3">
            {#if $recoveryAlert.category === "permission" || $recoveryAlert.storageError}
                <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    dataTestId="mapEditorRecoveryDownload"
                    onclick={downloadDraft}
                >
                    {$LL.mapEditor.map.draftExport()}
                </Button>
            {:else}
                <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    dataTestId="mapEditorRecoveryRetry"
                    disabled={$recoveryAlert.retrying}
                    onclick={$recoveryAlert.retry}
                >
                    {$LL.mapEditor.map.draftRetry()}
                </Button>
            {/if}
            {#if $recoveryAlert.category === "permission"}
                <Button
                    type="button"
                    size="sm"
                    variant="light"
                    appearance="border"
                    dataTestId="mapEditorRecoveryDismiss"
                    onclick={$recoveryAlert.dismiss}
                >
                    {$LL.mapEditor.map.draftDismiss()}
                </Button>
            {:else}
                <Button
                    type="button"
                    size="sm"
                    variant="light"
                    appearance="border"
                    dataTestId="mapEditorRecoveryDiscard"
                    disabled={!$recoveryAlert.storageError && $recoveryAlert.retrying}
                    onclick={$recoveryAlert.discard}
                >
                    {$LL.mapEditor.map.draftDiscard()}
                </Button>
            {/if}
        </div>
    </aside>
{/if}
