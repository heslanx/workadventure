<script lang="ts">
    import { flushSync, onMount } from "svelte";
    import { LL } from "../../../../i18n/i18n-svelte";
    import { isInActiveConversationStore } from "../../../Stores/StreamableCollectionStore";
    import { askedToLeave, askToLeave, stopAsking } from "../stores/leaveGuard";
    import PrefRow from "./PrefRow.svelte";

    // A row whose action takes the member out of the office: the editors and the install are scenes of their own, and
    // opening one disconnects from the room and from any conversation. The row asks first, in the dialog, and says
    // what will happen. Nothing proves that the member is alone in the room (the list of players is empty until the room
    // answers), so it always asks; only the sentence follows what is known, whether a conversation is going on.

    type Props = {
        title: string;
        hint?: string;
        /** An action that ends something, such as logging out. */
        danger?: boolean;
        /** Runs once the member has confirmed. */
        onconfirm: () => void;
    } & (
        | {
              /** What the member goes out to do, finishing "to ...": it names the sentence and the button. */
              reason: string;
              endsSession?: false;
          }
        | {
              /** The session ends: the way back is to log in again. */
              endsSession: true;
              reason?: undefined;
          }
    );

    let { title, hint, danger = false, onconfirm, reason, endsSession }: Props = $props();
    const id = $props.id();
    let row: ReturnType<typeof PrefRow> | undefined = $state();
    let stay: HTMLButtonElement | undefined = $state();

    let t = $derived($LL.konclui.preferences.leave);
    let asking = $derived($askedToLeave === id);
    let consequence = $derived.by(() => {
        if (endsSession) {
            return $isInActiveConversationStore ? t.logoutConsequenceInConversation() : t.logoutConsequence();
        }
        const words = { reason: reason ?? "" };
        return $isInActiveConversationStore ? t.consequenceInConversation(words) : t.consequence(words);
    });
    let confirmLabel = $derived(endsSession ? t.logoutConfirm() : t.confirm({ reason: reason ?? "" }));

    // A question left open when the section goes is closed with it.
    onMount(() => () => stopAsking(id));

    /** The first stop is the safe one: Enter on the row, and again, stays. */
    function ask(): void {
        askToLeave(id);
        flushSync();
        stay?.focus();
    }

    /** Back to the row, which is still there: the focus does not fall to the page when the question goes. */
    function cancel(): void {
        row?.focus();
        stopAsking(id);
    }

    function confirm(): void {
        stopAsking(id);
        onconfirm();
    }

    /** Esc answers the question, and does not also close the dialog. */
    function escape(event: KeyboardEvent): void {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        cancel();
    }
</script>

<PrefRow bind:this={row} {title} {hint} {danger} kind="leaves" onclick={ask} />
{#if asking}
    <div class="k-pref-item k-pref-stack k-pref-confirm" role="group" aria-labelledby="{id}-question">
        <span class="k-pref-text"><small id="{id}-question">{consequence}</small></span>
        <span class="k-pref-actions">
            <button bind:this={stay} type="button" class="k-pref-button" onclick={cancel} onkeydown={escape}>
                {t.stay()}
            </button>
            <button type="button" class="k-pref-button" class:danger onclick={confirm} onkeydown={escape}>
                {confirmLabel}
            </button>
        </span>
    </div>
{/if}
