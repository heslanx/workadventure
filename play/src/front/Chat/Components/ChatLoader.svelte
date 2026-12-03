<script lang="ts">
    import { IconLoader } from "@wa-icons";

    interface Props {
        label: string;
    }

    let { label }: Props = $props();
</script>

<div class="text-(--k-fg-muted) flex flex-col items-center my-10 gap-3" role="status" aria-busy="true">
    <IconLoader aria-hidden="true" class="animate-[spin_2s_linear_infinite] text-(--k-accent)" font-size={32} />
    <p class="m-0 text-sm font-medium text-(--k-fg-2)">
        {label}
    </p>
</div>
