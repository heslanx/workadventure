<script lang="ts">
    import Button from "../UI/Button.svelte";

    interface Props {
        /** What is true of the device now and what to do about it; empty when there is nothing to say. */
        text: string;
        /** A problem to fix, drawn as one, as against a plain fact. The words say it too: colour is not the signal. */
        problem?: boolean;
        retryLabel?: string;
        onretry?: () => void;
        testId?: string;
    }

    let { text, problem = false, retryLabel, onretry, testId }: Props = $props();
</script>

<!-- The region stays on the page, so a change of state is announced when its text changes. -->
<div class="w-full mb-3 flex flex-col items-start gap-2 text-sm" role="status" data-testid={testId}>
    {#if text !== ""}
        <p class="m-0 leading-snug {problem ? 'text-(--k-danger-text)' : 'text-(--k-fg-2)'}">{text}</p>
        {#if onretry !== undefined && retryLabel !== undefined}
            <Button
                type="button"
                variant="secondary"
                class="h-11 rounded-full px-5 font-semibold"
                onclick={(event) => {
                    event.preventDefault();
                    onretry();
                }}
            >
                {retryLabel}
            </Button>
        {/if}
    {/if}
</div>
