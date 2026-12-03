<script lang="ts">
    import PopupGeneric from "../Modal/Popup.svelte";
    import Button from "../UI/Button.svelte";
    import LL from "../../../i18n/i18n-svelte";
    import { modals } from "@wa-modals";

    interface Props {
        isOpen: boolean;
        onDeleteEntities: () => void;
        onKeepEntities: () => void;
        onCancel: () => void;
    }

    let { isOpen, onDeleteEntities, onKeepEntities, onCancel }: Props = $props();
</script>

<PopupGeneric {isOpen}>
    {#snippet title()}
        <h2 class="m-0 text-lg font-bold text-(--k-fg)">
            {$LL.mapEditor.areaEditor.actionPopupOnPersonalAreaWithEntities.title()}
        </h2>
    {/snippet}
    {#snippet content()}
        <p class="m-0 text-sm text-(--k-fg-2) text-center">
            {$LL.mapEditor.areaEditor.actionPopupOnPersonalAreaWithEntities.description()}
        </p>
    {/snippet}
    {#snippet action()}
        <div class="flex flex-wrap items-center justify-end gap-2 w-full">
            <Button
                variant="light"
                appearance="ghost"
                class="flex-1 min-h-11"
                onclick={() => {
                    onCancel();
                    modals.close();
                }}
            >
                {$LL.mapEditor.areaEditor.actionPopupOnPersonalAreaWithEntities.buttons.cancel()}
            </Button>
            <Button
                variant="secondary"
                class="flex-1 min-h-11"
                onclick={() => {
                    onKeepEntities();
                    modals.close();
                }}
            >
                {$LL.mapEditor.areaEditor.actionPopupOnPersonalAreaWithEntities.buttons.keep()}
            </Button>
            <Button
                variant="danger"
                class="flex-1 min-h-11"
                onclick={() => {
                    onDeleteEntities();
                    modals.close();
                }}
            >
                {$LL.mapEditor.areaEditor.actionPopupOnPersonalAreaWithEntities.buttons.remove()}
            </Button>
        </div>
    {/snippet}
</PopupGeneric>
