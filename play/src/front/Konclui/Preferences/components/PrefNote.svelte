<script lang="ts">
    interface Props {
        /** The id the control refers to with `aria-describedby`. */
        id: string;
        /** The hint, or what stands in its place: why the control cannot act, or the problem with the last change. */
        text: string | undefined;
        /** The text is a problem: it is shown as one. */
        error?: boolean;
    }

    let { id, text, error = false }: Props = $props();
</script>

<!-- The note under the title of a control. `aria-describedby` is read on focus only, so the note is a live region
     too: when its text changes (a change that failed, a control that can no longer act) it is read, as one sentence. -->
{#if text}
    <small {id} class:k-pref-error={error} aria-live="polite" aria-atomic="true">{text}</small>
{/if}
