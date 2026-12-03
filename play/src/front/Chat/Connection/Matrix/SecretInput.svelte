<script lang="ts">
    import LL from "../../../../i18n/i18n-svelte";
    import { chatInputFocusStore } from "../../../Stores/ChatStore";
    import { IconEye, IconEyeOff } from "@wa-icons";

    interface Props {
        id: string;
        label: string;
        value: string;
        dataTestId: string;
        placeholder?: string;
        mono?: boolean;
        invalid?: boolean;
        onEnter?: () => void;
    }

    let {
        id,
        label,
        value = $bindable(),
        dataTestId,
        placeholder = undefined,
        mono = false,
        invalid = false,
        onEnter = undefined,
    }: Props = $props();

    let revealed = $state(false);
</script>

<div class="flex flex-col gap-1.5">
    <label for={id} class="m-0 text-sm font-bold text-(--k-fg)">{label}</label>
    <div
        data-invalid={invalid || undefined}
        class="secret-input-box flex items-center rounded-md border border-solid bg-(--k-well) {invalid
            ? 'border-(--k-danger-text)'
            : 'border-(--k-border) focus-within:border-(--k-border-strong)'}"
    >
        <input
            {id}
            type={revealed ? "text" : "password"}
            autocomplete="new-password"
            spellcheck="false"
            data-testid={dataTestId}
            aria-invalid={invalid}
            class="grow min-w-0 bg-transparent border-0 outline-none focus-visible:outline-none focus:ring-0 focus:shadow-none text-(--k-fg) placeholder:text-sm placeholder:text-(--k-fg-muted) px-3 py-2 {mono
                ? 'font-mono tracking-wide'
                : ''}"
            {placeholder}
            bind:value
            onkeydown={(event) => {
                if (event.key === "Enter") onEnter?.();
            }}
            onfocusin={() => chatInputFocusStore.set(true)}
            onfocusout={() => chatInputFocusStore.set(false)}
        />
        <button
            type="button"
            class="k-focus-ring hit-area flex items-center justify-center px-3 py-2 text-(--k-fg-muted) hover:text-(--k-fg) rounded-md"
            aria-label={revealed ? $LL.chat.e2ee.hideSecret() : $LL.chat.e2ee.showSecret()}
            aria-pressed={revealed}
            onclick={() => (revealed = !revealed)}
        >
            {#if revealed}<IconEyeOff font-size="18" aria-hidden="true" />{:else}<IconEye
                    font-size="18"
                    aria-hidden="true"
                />{/if}
        </button>
    </div>
</div>

<style>
    .secret-input-box:has(input:focus-visible) {
        outline: var(--k-focus);
        outline-offset: var(--k-focus-offset);
    }

    .secret-input-box[data-invalid="true"]:has(input:focus-visible) {
        outline-color: var(--k-danger-text);
    }
</style>
