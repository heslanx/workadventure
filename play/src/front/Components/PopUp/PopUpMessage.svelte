<script lang="ts">
    import TextGlobalMessage from "../Menu/TextGlobalMessage.svelte";
    import { consoleGlobalMessageManagerVisibleStore } from "../../Stores/ConsoleGlobalMessageManagerStore";
    import Button from "../UI/Button.svelte";
    import PopUpContainer from "./PopUpContainer.svelte";

    interface Props {
        onclose?: () => void;
    }

    const { onclose }: Props = $props();

    // export let message: string;
    // export let click: () => void;
    // export let userInputManager: UserInputManager;

    function closeBanner() {
        onclose?.();
        consoleGlobalMessageManagerVisibleStore.set(false);
    }
</script>

<PopUpContainer reduceOnSmallScreen={true}>
    <div class="flex pointer-events-auto">
        <div class="grow">
            <p class="text-center text-sm font-semibold mt-0">New Message</p>
        </div>
    </div>
    <div class="max-h-[140px] overflow-y-auto overflow-x-hidden pointer-events-auto">
        <div class="break-words">
            <TextGlobalMessage />
        </div>
    </div>
    {#snippet buttons()}
        <!-- TODO -->
        <Button variant="light" appearance="ghost" class="w-1/2">Send Message</Button>
        <!-- Mettre l'action du send message -->
        <Button variant="secondary" class="w-1/2" onclick={closeBanner}>Close</Button>
    {/snippet}
</PopUpContainer>
