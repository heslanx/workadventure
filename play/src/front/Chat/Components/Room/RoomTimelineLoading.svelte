<script lang="ts">
    import LL from "../../../../i18n/i18n-svelte";
    import Skeleton from "../../../Components/UI/Skeleton.svelte";
    import { IconLoader } from "@wa-icons";

    // Alternating sides, so the placeholder reads as a conversation rather than a list.
    const BUBBLES = [
        { mine: false, width: "w-7/12" },
        { mine: false, width: "w-4/12" },
        { mine: true, width: "w-8/12" },
        { mine: false, width: "w-5/12" },
        { mine: true, width: "w-3/12" },
    ];
</script>

<!-- Fades in after 300 ms so a cache hit doesn't flash it; the label only shows past 5 s. -->
<li
    class="skeleton w-full flex flex-col gap-1 px-4 pb-3 opacity-0"
    role="status"
    aria-busy="true"
    aria-label={$LL.chat.timeLine.loadingMessages()}
    data-testid="roomTimelineLoading"
>
    {#each BUBBLES as bubble, index (index)}
        <Skeleton
            class="h-8 rounded-lg {bubble.width} {bubble.mine
                ? 'self-end rounded-br-none !bg-(--k-accent)/25'
                : 'self-start rounded-bl-none'} {index > 0 && bubble.mine !== BUBBLES[index - 1].mine ? 'mt-3' : ''}"
        />
    {/each}
    <div
        class="slow self-center mt-3 flex items-center gap-2 rounded-full bg-(--k-elevated) px-3 py-1 text-sm text-(--k-fg-2) opacity-0"
    >
        <IconLoader aria-hidden="true" class="animate-[spin_2s_linear_infinite]" font-size={14} />
        {$LL.chat.timeLine.loadingMessages()}
    </div>
</li>

<style>
    .skeleton {
        animation: reveal 0s 300ms forwards;
    }
    .slow {
        animation: reveal 0s 5s forwards;
    }
    @keyframes reveal {
        to {
            opacity: 1;
        }
    }
</style>
