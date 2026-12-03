<script lang="ts">
    import type { Snippet } from "svelte";
    import { onDestroy } from "svelte";
    import { inputFormFocusStore } from "../../../Stores/UserInputStore";
    import ButtonClose from "../../Input/ButtonClose.svelte";
    import EmptyState from "../../UI/EmptyState.svelte";
    import { LL } from "../../../../i18n/i18n-svelte";
    import { IconInfoCircle } from "@wa-icons";

    interface Props {
        onclose?: () => void;
        onkeypress?: (event: KeyboardEvent) => void;
        header?: Snippet;
        content?: Snippet;
    }

    let { onclose, onkeypress, header, content }: Props = $props();

    onDestroy(() => {
        inputFormFocusStore.set(false);
    });
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="property-settings-container" role="group" {onkeypress}>
    <div class="header relative font-bold flex items-center flex-col">
        <div class="flex items-center justify-between w-full">
            <div class="ps-3">
                {#if header}
                    {@render header()}
                {:else}
                    _MISSING_
                {/if}
            </div>
            <ButtonClose
                onclick={() => {
                    onclose?.();
                }}
                bgColor="bg-white/20"
                hoverColor="bg-white/30"
                size="sm"
            />
        </div>
        <span class="w-full bg-(--k-border-subtle) h-[1px] my-3"></span>
    </div>
    <div class="content">
        {#if content}
            {@render content()}
        {:else}
            <EmptyState size="sm" description={$LL.mapEditor.properties.noProperties()}>
                {#snippet icon()}
                    <IconInfoCircle class="size-6" aria-hidden="true" />
                {/snippet}
            </EmptyState>
        {/if}
    </div>
</div>
