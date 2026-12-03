<script lang="ts">
    import type { Snippet } from "svelte";
    import { fade } from "../../Utils/reducedMotion";

    interface Props {
        children?: Snippet;
    }

    let { children }: Props = $props();
</script>

<div
    class="fixed inset-0 z-[3000] pointer-events-none"
    data-testid="onboarding-step"
    transition:fade={{ duration: 300 }}
>
    <!-- Content slot -->
    <div class="relative z-10 pointer-events-none">
        {@render children?.()}
    </div>
</div>
