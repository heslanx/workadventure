<script lang="ts">
    import { LL } from "../../../i18n/i18n-svelte";
    import type { EntryScreen } from "./entryFlow";
    import type { EntrySceneManager } from "./entryFlowSession";
    import { goBackInEntryFlow, joinEntryFlow } from "./entryFlowSession";
    import { IconChevronLeft } from "@wa-icons";

    interface Props {
        /** The entry screen this control sits on. */
        screen: EntryScreen;
        game?: { scene: EntrySceneManager };
        /** Runs just before the screen is left, for what the screen itself has to let go of. */
        onleave?: () => void;
        class?: string;
    }

    let { screen, game, onleave, class: className = "" }: Props = $props();

    // svelte-ignore state_referenced_locally
    const step = joinEntryFlow(screen, game);

    function back(): void {
        onleave?.();
        goBackInEntryFlow(screen);
    }
</script>

<!-- Only where there is a screen before this one: the first screen of a session has nothing to go back to. -->
{#if step?.previous !== undefined}
    <button
        type="button"
        class="entryBack inline-flex h-11 min-w-11 cursor-pointer items-center justify-center gap-1 rounded-full border-0 bg-transparent px-4 text-base font-semibold text-(--k-fg) hover:bg-(--k-hover) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--k-accent) {className}"
        data-testid="entry-back"
        onclick={back}
    >
        <IconChevronLeft font-size="20" aria-hidden="true" />
        {$LL.login.back()}
    </button>
{/if}
