<script module lang="ts">
    export interface ComposerAction {
        id: string;
        label: string;
        description?: string;
        image?: string;
        icon?: "file" | "poll" | "questions";
        run: () => void;
    }
</script>

<script lang="ts">
    import { tick } from "svelte";
    import { IconApps, IconHelpCircle, IconList, IconPaperclip, IconPlus } from "@wa-icons";

    interface Props {
        actions: ComposerAction[];
        label: string;
        disabled?: boolean;
        describedBy?: string;
        onopen?: () => void;
    }

    let { actions, label, disabled = false, describedBy, onopen }: Props = $props();
    let open = $state(false);
    let trigger: HTMLButtonElement | undefined = $state();
    let menu: HTMLDivElement | undefined = $state();

    $effect(() => {
        if (open && (disabled || actions.length === 0)) close();
    });

    async function toggle() {
        if (disabled) return;
        open = !open;
        if (open) {
            onopen?.();
            await tick();
            if (open) menu?.querySelector<HTMLButtonElement>("[role=menuitem]")?.focus();
        }
    }

    function close(restoreFocus = false) {
        open = false;
        if (restoreFocus) trigger?.focus();
    }

    function onWindowPointerDown(event: PointerEvent) {
        if (open && event.target instanceof Node && !menu?.contains(event.target) && !trigger?.contains(event.target)) {
            close();
        }
    }

    function onWindowFocusIn(event: FocusEvent) {
        if (open && event.target instanceof Node && !menu?.contains(event.target) && event.target !== trigger) close();
    }

    function onFocusOut(event: FocusEvent) {
        const next = event.relatedTarget;
        if (open && next instanceof Node && next !== trigger && !menu?.contains(next)) close();
    }

    function onWindowKeydown(event: KeyboardEvent) {
        if (open && event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            close(true);
        }
    }

    function onMenuKeydown(event: KeyboardEvent) {
        event.stopPropagation();
        if (event.key === "Escape") {
            event.preventDefault();
            close(true);
            return;
        }
        if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
        const items = Array.from(menu?.querySelectorAll<HTMLButtonElement>("[role=menuitem]") ?? []);
        if (!items.length) return;
        const current = items.indexOf(document.activeElement as HTMLButtonElement);
        const next =
            event.key === "Home"
                ? 0
                : event.key === "End"
                  ? items.length - 1
                  : (current + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
        event.preventDefault();
        items[next].focus();
    }
</script>

<svelte:window onpointerdown={onWindowPointerDown} onfocusin={onWindowFocusIn} onkeydown={onWindowKeydown} />

{#if actions.length > 0}
    <button
        type="button"
        bind:this={trigger}
        data-testid="addApplicationButton"
        class="relative p-0 m-0 h-11 w-11 flex items-center justify-center hover:bg-white/10 rounded-md shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white/70 aria-disabled:opacity-30 aria-disabled:cursor-not-allowed aria-disabled:hover:bg-transparent"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-disabled={disabled}
        aria-describedby={disabled ? describedBy : undefined}
        onclick={toggle}
        onfocusout={onFocusOut}
    >
        <IconPaperclip aria-hidden="true" font-size={19} />
        <IconPlus aria-hidden="true" class="absolute end-1 top-1" font-size={12} />
    </button>
    {#if open}
        <div
            class="composer-actions absolute bottom-full start-2 end-2 z-50 mb-2 rounded-xl border border-solid border-white/15 bg-contrast shadow-xl text-white"
        >
            <div class="px-3 pt-3 pb-1 text-xs font-semibold text-white/70">{label}</div>
            <div
                bind:this={menu}
                role="menu"
                tabindex="-1"
                aria-label={label}
                onkeydown={onMenuKeydown}
                onfocusout={onFocusOut}
                class="max-h-[min(50vh,24rem)] overflow-y-auto p-1.5"
            >
                {#each actions as action (action.id)}
                    <button
                        type="button"
                        role="menuitem"
                        data-testid={action.id}
                        class="m-0 flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-start text-sm text-white hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white/70"
                        onclick={() => {
                            close(true);
                            action.run();
                        }}
                    >
                        {#if action.image}
                            <img draggable="false" class="h-6 w-6 shrink-0 object-contain" src={action.image} alt="" />
                        {:else if action.icon === "file"}
                            <IconPaperclip aria-hidden="true" font-size={20} />
                        {:else if action.icon === "poll"}
                            <IconList aria-hidden="true" font-size={20} />
                        {:else if action.icon === "questions"}
                            <IconHelpCircle aria-hidden="true" font-size={20} />
                        {:else}
                            <IconApps aria-hidden="true" font-size={20} />
                        {/if}
                        <span class="min-w-0 flex-1">
                            <span class="block font-semibold">{action.label}</span>{#if action.description}<span
                                    class="block text-xs text-white/65"
                                >
                                    {action.description}
                                </span>{/if}
                        </span>
                    </button>
                {/each}
            </div>
        </div>
    {/if}
{/if}
