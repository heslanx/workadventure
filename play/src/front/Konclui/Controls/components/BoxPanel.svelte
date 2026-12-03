<script lang="ts">
    import type { Snippet } from "svelte";
    import type { HTMLAttributes } from "svelte/elements";

    /** A card inside a `Box` (`.k-box-panel`): where the content is. Its padding follows the density of the box. */
    interface Props extends Omit<HTMLAttributes<HTMLDivElement>, "children" | "class"> {
        children: Snippet;
    }

    let { children, ...rest }: Props = $props();
</script>

<div class="k-box-panel" {...rest}>
    {@render children()}
</div>
