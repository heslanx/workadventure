<script lang="ts">
    import { onDestroy, onMount, tick } from "svelte";
    import { LL } from "../../../i18n/i18n-svelte";
    import { gameManager } from "../../Phaser/Game/GameManager";
    import { ABSOLUTE_PUSHER_URL } from "../../Enum/ComputedConst";
    import { isReducedMotion } from "../../Utils/reducedMotion";
    import { areCharacterTexturesValid } from "../../Connection/LocalUserUtils";
    import { analyticsClient } from "../../Administration/AnalyticsClient";
    import BodyIcon from "../Icons/BodyIcon.svelte";
    import EyesIcon from "../Icons/EyesIcon.svelte";
    import HairIcon from "../Icons/HairIcon.svelte";
    import HangerIcon from "../Icons/HangerIcon.svelte";
    import HatIcon from "../Icons/HatIcon.svelte";
    import SwordIcon from "../Icons/SwordIcon.svelte";
    import ShuffleIcon from "../Icons/ShuffleIcon.svelte";
    import Button from "../UI/Button.svelte";
    import EntryStepper from "../EntryFlow/EntryStepper.svelte";
    import type { EntrySceneManager } from "../EntryFlow/entryFlowSession";
    import WokaPreview from "./WokaPreview.svelte";
    import type { WokaBodyPart, WokaData, WokaTexture } from "./WokaTypes";
    import { getItemsPerRow } from "./ItemsPerRow";
    import WokaImage from "./WokaImage.svelte";

    interface Props {
        back: () => void;
        saveAndContinue: (texturesId: string[]) => void;
        game?: { scene: EntrySceneManager };
    }

    let { back, saveAndContinue, game }: Props = $props();

    let wokaData: WokaData | null = $state(null);
    let selectedBodyPart: WokaBodyPart = $state("body");
    let selectedTextures: Record<WokaBodyPart, string> = $state({
        body: "",
        eyes: "",
        hair: "",
        clothes: "",
        hat: "",
        accessory: "",
    });
    let isLoading = $state(true);
    let loadFailed = $state(false);
    // A problem with "Finish" is said above the footer: the editor stays, so the choice can be fixed and sent again.
    let saveProblem: "" | "noPartSelected" | "saveError" = $state("");
    let assetsDirection: number = $state(0);
    let tabButtons = $state<Array<HTMLButtonElement | undefined>>([]);

    const bodyPartOrder: WokaBodyPart[] = ["body", "eyes", "hair", "clothes", "hat", "accessory"];

    async function loadWokaData() {
        try {
            // A retry starts clean: a failure kept from the attempt before would hide the editor it just loaded.
            loadFailed = false;
            isLoading = true;
            wokaData = await gameManager.loadWokaData();

            loadSavedTextures();
        } catch (err) {
            console.error("Error loading Woka data:", err);
            loadFailed = true;
        } finally {
            isLoading = false;
        }
    }

    function loadSavedTextures() {
        try {
            const savedTextureIds = gameManager.getCharacterTextureIds();
            // Check that textures exist in the Woka data
            if (!wokaData) {
                throw new Error("Woka data is not loaded");
            }

            // Check if current textures is in the collections list
            const hasCustomizeTexture = [
                ...wokaData.body.collections,
                ...wokaData.eyes.collections,
                ...wokaData.hair.collections,
                ...wokaData.clothes.collections,
                ...wokaData.hat.collections,
                ...wokaData.accessory.collections,
            ].find((collection) =>
                collection.textures.find((texture) => savedTextureIds != null && savedTextureIds.includes(texture.id)),
            );

            // Initialize textures of customize Woka scene
            if (hasCustomizeTexture && savedTextureIds && savedTextureIds.length > 0) {
                bodyPartOrder.forEach((bodyPart, index) => {
                    if (savedTextureIds[index]) {
                        selectedTextures[bodyPart] = savedTextureIds[index];
                    }
                });
            } else {
                bodyPartOrder.forEach((bodyPart) => {
                    if (wokaData?.[bodyPart]?.collections?.[0]?.textures?.[0]) {
                        selectedTextures[bodyPart] = wokaData[bodyPart].collections[0].textures[0].id;
                    }
                });
            }
            // Trigger reactivity
            selectedTextures = { ...selectedTextures };
        } catch (err) {
            console.warn("Cannot load previous WOKA textures:", err);
        }
    }

    function selectTexture(bodyPart: WokaBodyPart, textureId: string) {
        saveProblem = "";
        selectedTextures[bodyPart] = textureId;
        selectedTextures = { ...selectedTextures };
    }

    function randomizeOutfit() {
        saveProblem = "";
        bodyPartOrder.forEach((bodyPart) => {
            if (wokaData?.[bodyPart]?.collections?.[0]?.textures) {
                const textures = wokaData[bodyPart].collections[0].textures;
                const randomIndex = Math.floor(Math.random() * textures.length);
                selectedTextures[bodyPart] = textures[randomIndex].id;
            }
        });
        selectedTextures = { ...selectedTextures }; // Trigger reactivity
    }

    function handlerSaveAndContinue() {
        saveProblem = "";
        try {
            const textureIds = bodyPartOrder.map((bodyPart) => selectedTextures[bodyPart]).filter(Boolean);
            if (!areCharacterTexturesValid(textureIds)) {
                saveProblem = "noPartSelected";
                return;
            }

            analyticsClient.trackAdminEvent("onboarding.custom_woka_selected");
            saveAndContinue(textureIds);
        } catch (err) {
            console.error("Error saving textures:", err);
            saveProblem = "saveError";
        }
    }

    function getAvailableTextures(collectionIndex: number, bodyPart: WokaBodyPart): WokaTexture[] {
        const textures = wokaData?.[bodyPart]?.collections?.[collectionIndex]?.textures || [];
        // If no body texture is selected, return the first texture by default
        /*if (bodyPart === "body" && !textures.map((texture) => texture.id).includes(selectedTextures[bodyPart])) {
            selectTexture("body", textures[0].id);
        }*/

        return textures;
    }

    function getTextureUrl(relativeUrl: string): string {
        if (relativeUrl.startsWith("http://") || relativeUrl.startsWith("https://")) {
            return relativeUrl;
        }

        return `${ABSOLUTE_PUSHER_URL}${relativeUrl}`;
    }

    function getBodyPartIcon(bodyPart: WokaBodyPart) {
        switch (bodyPart) {
            case "body":
                return BodyIcon;
            case "eyes":
                return EyesIcon;
            case "hair":
                return HairIcon;
            case "clothes":
                return HangerIcon;
            case "hat":
                return HatIcon;
            case "accessory":
                return SwordIcon;
            default:
                return null;
        }
    }

    let timeOutToScroll: ReturnType<typeof setTimeout> | null = null;
    function selectBodyPart(bodyPart: WokaBodyPart) {
        selectedBodyPart = bodyPart;

        // Clear previous timeout if it exists
        if (timeOutToScroll) clearTimeout(timeOutToScroll);
        timeOutToScroll = setTimeout(() => {
            timeOutToScroll = null; // Reset timeout variable
            // Check if texture to the body part selected is empty
            if (selectedTextures[selectedBodyPart] === "") return;
            // Get element by body part and texture id
            let element = document.getElementById(`texture-${selectedBodyPart}-${selectedTextures[selectedBodyPart]}`);
            // If element is not found, do nothing
            if (!element) {
                // Get the first texture of the body part element
                element = document.querySelector(
                    `#texture-${selectedBodyPart}-${wokaData?.[selectedBodyPart]?.collections?.[0]?.textures?.[0]?.id}`,
                );
                if (!element) return; // If still not found, exit
            }
            // Scroll to the element
            element.scrollIntoView({ behavior: isReducedMotion() ? "auto" : "smooth", block: "end", inline: "end" });
        }, 100); // Delay to ensure the DOM is updated
    }

    async function handleTabKeydown(event: KeyboardEvent, index: number) {
        let nextIndex: number | undefined;
        switch (event.key) {
            case "ArrowRight":
                nextIndex = (index + 1) % bodyPartOrder.length;
                break;
            case "ArrowLeft":
                nextIndex = (index - 1 + bodyPartOrder.length) % bodyPartOrder.length;
                break;
            case "Home":
                nextIndex = 0;
                break;
            case "End":
                nextIndex = bodyPartOrder.length - 1;
                break;
            default:
                return;
        }
        event.preventDefault();
        event.stopPropagation();
        selectBodyPart(bodyPartOrder[nextIndex]);
        await tick();
        tabButtons[nextIndex]?.focus();
    }

    let enterPressed = false;

    // Function to handle keyboard navigation
    function useKeyBoardNavigation(event: KeyboardEvent) {
        if (!wokaData) return;
        if (event.target instanceof Element && event.target.closest('[role="tablist"]')) return;
        if (
            event.key === "ArrowLeft" ||
            event.key === "ArrowRight" ||
            event.key === "ArrowUp" ||
            event.key === "ArrowDown"
        ) {
            event.preventDefault();
            const textures = [];
            if (wokaData[selectedBodyPart]) {
                textures.push(...wokaData[selectedBodyPart].collections.flatMap((collection) => collection.textures));
            }
            const currentIndex = textures.findIndex((texture) => texture.id === selectedTextures[selectedBodyPart]);
            let newIndex = currentIndex;
            if (event.key === "ArrowLeft") {
                newIndex = Math.max(currentIndex - 1, 0);
            } else if (event.key === "ArrowRight") {
                newIndex = Math.min(currentIndex + 1, textures.length - 1);
            } else if (event.key === "ArrowUp") {
                const itemsPerRow = getItemsPerRow(document.getElementById(`woka-line-0`));
                newIndex = Math.max(currentIndex - itemsPerRow, 0);
            } else if (event.key === "ArrowDown") {
                const itemsPerRow = getItemsPerRow(document.getElementById(`woka-line-0`));
                newIndex = Math.min(currentIndex + itemsPerRow, textures.length - 1);
            }
            if (newIndex !== currentIndex) {
                selectTexture(selectedBodyPart, textures[newIndex].id);
                // Scroll to the newly selected texture
                const element = document.getElementById(`texture-${selectedBodyPart}-${textures[newIndex].id}`);
                if (element) {
                    element.scrollIntoView({
                        behavior: isReducedMotion() ? "auto" : "smooth",
                        block: "nearest",
                        inline: "nearest",
                    });
                }
            }
        } else if (event.key === "Enter") {
            enterPressed = true;
        }
    }

    function useKeyBoardNavigationUp(event: KeyboardEvent) {
        if (!wokaData) return;
        if (event.key === "Enter" && enterPressed) {
            enterPressed = false;
            if (selectedBodyPart === "accessory") {
                // If it's the last body part, save and continue
                handlerSaveAndContinue();
            } else {
                selectNextBodyPart();
            }
        }
    }

    function selectNextBodyPart() {
        const currentIndex = bodyPartOrder.indexOf(selectedBodyPart);
        const nextIndex = (currentIndex + 1) % bodyPartOrder.length;
        selectedBodyPart = bodyPartOrder[nextIndex];
    }

    onMount(async () => {
        await loadWokaData();
        selectedBodyPart = bodyPartOrder[0];
        // Document event listener for keyboard navigation
        document.addEventListener("keydown", useKeyBoardNavigation);
        document.addEventListener("keyup", useKeyBoardNavigationUp);
    });

    onDestroy(() => {
        if (timeOutToScroll) {
            clearTimeout(timeOutToScroll);
            timeOutToScroll = null;
        }
        // Remove keyboard navigation listener
        document.removeEventListener("keydown", useKeyBoardNavigation);
        document.removeEventListener("keyup", useKeyBoardNavigationUp);
    });
</script>

<div
    class="mobile-webkit w-screen h-full flex flex-col items-center justify-center gap-3 p-4 overflow-y-auto overscroll-contain bg-(--k-page)"
>
    <EntryStepper screen="avatar" {game} />
    <div
        class="mobile-webkit rounded-(--k-radius-surface) flex flex-col max-w-4xl w-full flex-1 min-h-0 md:flex-none md:h-[70vh] relative bg-(--k-card) border border-solid border-(--k-border)"
    >
        {#if isLoading}
            <div class="flex items-center justify-center h-64">
                <div
                    class="animate-spin rounded-full h-12 w-12 border-b-2 border-(--k-accent)"
                    role="status"
                    aria-label={$LL.a11y.compLoading()}
                ></div>
            </div>
        {:else if loadFailed}
            <div class="text-center text-(--k-danger-text) p-6" role="alert">
                <p>{$LL.woka.loadError()}</p>
                <button
                    type="button"
                    class="mt-2 px-6 h-12 cursor-pointer rounded-full font-semibold bg-(--k-accent) text-(--k-on-accent) hover:bg-(--k-accent-hover) active:bg-(--k-accent-active) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--k-accent)"
                    data-testid="woka-retry"
                    onclick={loadWokaData}
                >
                    {$LL.woka.retry()}
                </button>
            </div>
        {:else}
            <div class="flex-1 flex flex-col sm:flex-row items-start gap-6 min-h-0 p-6">
                <div class="flex flex-row gap-4 w-full sm:w-fit">
                    <div class="flex flex-col gap-2">
                        <WokaPreview
                            {selectedTextures}
                            {wokaData}
                            {getTextureUrl}
                            onrotate={(direction) => {
                                assetsDirection = direction;
                            }}
                        />

                        <div class="mt-4 space-y-2">
                            <Button
                                size="sm"
                                variant="light"
                                appearance="border"
                                class="w-full rounded-full border-(--k-border-strong) bg-(--k-card) text-(--k-fg) font-semibold hover:bg-(--k-hover) flex flex-row items-center gap-2"
                                onclick={randomizeOutfit}
                            >
                                {#snippet icon()}
                                    <ShuffleIcon strokeColor="stroke-(--k-fg)" width="w-4" height="h-4" />
                                {/snippet}
                                <span>{$LL.woka.customWoka.randomize()}</span>
                            </Button>
                        </div>
                    </div>
                </div>

                <div class="flex flex-col flex-1 w-full h-full min-h-0 min-w-0">
                    <div
                        class="k-scroll-x flex flex-nowrap sm:flex-wrap gap-1 mb-4 w-full overflow-x-auto pb-1"
                        role="tablist"
                        aria-label={$LL.woka.customWoka.title()}
                    >
                        {#each bodyPartOrder as bodyPart, index (bodyPart)}
                            {@const BodyPartIcon = getBodyPartIcon(bodyPart)}
                            {@const active = selectedBodyPart === bodyPart}
                            <button
                                bind:this={tabButtons[index]}
                                id="woka-part-tab-{bodyPart}"
                                type="button"
                                role="tab"
                                aria-selected={active}
                                aria-controls="woka-part-panel"
                                tabindex={active ? 0 : -1}
                                class="k-focus-ring k-focus-inset shrink-0 sm:flex-1 min-h-11 px-3 py-2 flex flex-row items-center justify-center gap-2 border-b-2 cursor-pointer transition-colors motion-reduce:transition-none {active
                                    ? 'text-(--k-fg) border-(--k-accent)'
                                    : 'text-(--k-fg-2) border-(--k-border-subtle) hover:text-(--k-fg)'}"
                                onclick={() => selectBodyPart(bodyPart)}
                                onkeydown={(event) => {
                                    handleTabKeydown(event, index).catch((error) => {
                                        console.error("Failed to handle tab navigation:", error);
                                    });
                                }}
                                style="border-bottom-style: solid;"
                            >
                                <BodyPartIcon
                                    height="h-5"
                                    width="w-5"
                                    strokeColor={active ? "stroke-(--k-fg)" : "stroke-(--k-fg-2)"}
                                    fillColor={active ? "fill-(--k-fg)" : "fill-(--k-fg-2)"}
                                />
                                {$LL.woka.customWoka.parts[bodyPart]()}
                            </button>
                        {/each}
                    </div>

                    <div
                        id="woka-part-panel"
                        role="tabpanel"
                        aria-labelledby="woka-part-tab-{selectedBodyPart}"
                        class="rounded-lg flex flex-col flex-1 min-h-0 min-w-0"
                    >
                        <h3 class="text-[1.25rem] font-bold leading-tight tracking-[-0.01em] text-(--k-fg)">
                            {$LL.woka.customWoka.parts[selectedBodyPart]()}
                        </h3>
                        <div
                            class="k-scroll-y flex-none lg:flex-1 flex flex-col items-start gap-0 min-h-0 min-w-0 max-h-full overflow-y-auto overscroll-contain overflow-x-auto scroll-mask py-[20px]"
                        >
                            {#each wokaData?.[selectedBodyPart]?.collections || [] as collection, collectionIndex (collection.name)}
                                <p class="text-xs font-semibold text-(--k-fg-muted) mb-1 mt-4 p-0">{collection.name}</p>
                                <div
                                    class="w-full flex flex-row flex-wrap items-start justify-start gap-3"
                                    id={`woka-line-${collectionIndex}`}
                                >
                                    {#each getAvailableTextures(collectionIndex, selectedBodyPart) as texture (texture.id)}
                                        <button
                                            class="rounded-(--k-radius-menu) border-2 border-solid box-border p-0 h-fit focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--k-accent) {selectedTextures[
                                                selectedBodyPart
                                            ] === texture.id
                                                ? 'bg-(--k-hover) border-(--k-accent)'
                                                : 'bg-(--k-elevated) hover:bg-(--k-hover) border-transparent'}"
                                            onclick={() => selectTexture(selectedBodyPart, texture.id)}
                                            id={`texture-${selectedBodyPart}-${texture.id}`}
                                            aria-label={texture.name}
                                            aria-pressed={selectedTextures[selectedBodyPart] === texture.id}
                                        >
                                            <WokaImage
                                                selectedTextures={{ [selectedBodyPart]: texture.id }}
                                                {wokaData}
                                                {getTextureUrl}
                                                classList="p-2"
                                                direction={assetsDirection}
                                            />
                                        </button>
                                    {/each}
                                </div>
                            {/each}
                        </div>
                    </div>
                </div>
            </div>
            {#if saveProblem}
                <p
                    class="m-0 px-6 py-2 text-sm text-center text-(--k-danger-text)"
                    role="alert"
                    data-testid="woka-save-problem"
                >
                    {saveProblem === "noPartSelected"
                        ? $LL.woka.customWoka.noPartSelected()
                        : $LL.woka.customWoka.saveError()}
                </p>
            {/if}
            <div
                class="w-full p-3 flex flex-row items-center gap-2 border-t-2 border-t-(--k-border-subtle)"
                style="border-top-style: solid;"
            >
                <button
                    class="w-full h-12 px-4 rounded-full border border-solid border-(--k-border-strong) bg-(--k-card) text-(--k-fg) font-semibold hover:bg-(--k-hover) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--k-accent)"
                    onclick={back}
                >
                    {$LL.woka.customWoka.navigation.backToDefaultWoka()}
                </button>
                <button
                    class="selectCharacterSceneFormSubmit w-full h-12 px-4 rounded-full font-semibold bg-(--k-accent) text-(--k-on-accent) hover:bg-(--k-accent-hover) active:bg-(--k-accent-active) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--k-accent)"
                    onclick={handlerSaveAndContinue}
                >
                    {$LL.woka.customWoka.navigation.finish()}
                </button>
            </div>
        {/if}
    </div>
</div>

<style>
    .mobile-webkit {
        max-height: -webkit-fill-available !important;
    }
    .scroll-mask {
        mask-image: linear-gradient(to bottom, transparent 0px, black 40px, black calc(100% - 40px), transparent 100%);
        -webkit-mask-image: linear-gradient(
            to bottom,
            transparent 0px,
            black 40px,
            black calc(100% - 40px),
            transparent 100%
        );
    }
</style>
