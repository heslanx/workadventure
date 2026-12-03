<script lang="ts">
    import type { Writable } from "svelte/store";
    import type { WokaData } from "./WokaTypes";
    import WokaImage from "./WokaImage.svelte";

    let {
        selected,
        data,
        direction,
        size,
        mapper,
    }: {
        selected: Writable<Record<string, string>>;
        data: Writable<WokaData | null>;
        direction: Writable<number>;
        size: Writable<number>;
        mapper: Writable<(url: string) => string>;
    } = $props();
</script>

<WokaImage
    selectedTextures={$selected}
    wokaData={$data}
    direction={$direction}
    canvasSize={$size}
    getTextureUrl={$mapper}
/>
