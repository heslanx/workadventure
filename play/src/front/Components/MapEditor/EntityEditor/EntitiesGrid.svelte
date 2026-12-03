<script lang="ts">
    import type { EntityVariant } from "../../../Phaser/Game/MapEditor/Entities/EntityVariant";
    import LL from "../../../../i18n/i18n-svelte";
    import EmptyState from "../../UI/EmptyState.svelte";
    import EntityItem from "./EntityItem/EntityItem.svelte";
    import { IconPhotoOff } from "@wa-icons";

    interface Props {
        entityPrefabVariants: EntityVariant[];
        onSelectEntity: (entityVariant: EntityVariant) => void;
        currentSelectedEntityId: string | undefined;
    }

    let { entityPrefabVariants, onSelectEntity, currentSelectedEntityId }: Props = $props();
</script>

{#if entityPrefabVariants.length === 0}
    <EmptyState size="sm" description={$LL.mapEditor.entityEditor.noImage()}>
        {#snippet icon()}
            <IconPhotoOff class="size-7" aria-hidden="true" />
        {/snippet}
    </EmptyState>
{:else}
    <div class="grid grid-cols-[repeat(auto-fit,minmax(64px,3.6em))] gap-2 justify-center">
        {#each entityPrefabVariants as entityPrefabVariant (entityPrefabVariant.defaultPrefab.id)}
            <EntityItem
                onselectentity={onSelectEntity}
                entityVariant={entityPrefabVariant}
                isActive={entityPrefabVariant.defaultPrefab.id === currentSelectedEntityId}
            />
        {/each}
    </div>
{/if}
