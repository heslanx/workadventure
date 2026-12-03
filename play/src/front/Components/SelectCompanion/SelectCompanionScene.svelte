<script lang="ts">
    import { LL } from "../../../i18n/i18n-svelte";
    import Button from "../UI/Button.svelte";
    import type { Game } from "../../Phaser/Game/Game";
    import type { SelectCompanionScene } from "../../Phaser/Login/SelectCompanionScene";
    import { SelectCompanionSceneName } from "../../Phaser/Login/SelectCompanionScene";
    import { collectionsSizeStore, selectedCollection } from "../../Stores/SelectCharacterSceneStore";
    import { analyticsClient } from "../../Administration/AnalyticsClient";
    import { localUserStore } from "../../Connection/LocalUserStore";
    import { gameManager } from "../../Phaser/Game/GameManager";
    import EntryStepper from "../EntryFlow/EntryStepper.svelte";
    import EntryBackButton from "../EntryFlow/EntryBackButton.svelte";
    import { isOpenedFromRoom } from "../EntryFlow/entryFlowSession";
    import { IconChevronLeft, IconChevronRight } from "@wa-icons";

    interface Props {
        game: Game;
    }

    let { game }: Props = $props();

    let selectCompanionScene = $derived(game.scene.getScene(SelectCompanionSceneName) as SelectCompanionScene);

    // Opened from the office (the profile menu leaves the map for it) and not on the way in.
    const openedFromRoom = isOpenedFromRoom();

    // The scene clears the saved companion when it starts (SelectCompanionScene.create) and saves one only when the
    // member chooses. Read before that, so that leaving without choosing puts it back and loses nothing.
    const savedCompanion = localUserStore.getCompanionTextureId();
    function restoreCompanion(): void {
        localUserStore.setCompanionTextureId(savedCompanion);
        gameManager.setCompanionTextureId(savedCompanion);
    }

    function backToOffice(): void {
        restoreCompanion();
        selectCompanionScene.closeScene();
    }

    /*function selectLeft() {
        selectCompanionScene.moveToLeft();
    }

    function selectRight() {
        selectCompanionScene.moveToRight();
    }*/

    function noCompanion() {
        selectCompanionScene.noCompagnion().catch((e) => console.error(e));
    }

    function selectCompanion() {
        selectCompanionScene.selectCompanion().catch((e) => console.error(e));
    }

    function selectLeftCollection() {
        selectCompanionScene.selectPreviousCompanionCollection();
    }

    function selectRightCollection() {
        selectCompanionScene.selectNextCompanionCollection();
    }
</script>

<div class="pointer-events-none fixed inset-x-0 top-6 px-4">
    <EntryStepper screen="companion" {game} onleave={restoreCompanion} />
</div>
<section class="text-center absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-[calc(50%+20vh)] h-16">
    <h1 class="m-0 text-(--k-fg) text-lg font-bold">
        {$LL.companion.select.title()}
    </h1>
</section>
<section class="category flex flex-row justify-center">
    {#if $collectionsSizeStore > 1 && $selectedCollection}
        <button
            type="button"
            aria-label={$LL.a11y.compPreviousCollection()}
            class="hit-area-lg light mr-2 selectCharacterButton"
            onclick={(event) => {
                event.preventDefault();
                selectLeftCollection();
            }}
        >
            <IconChevronLeft aria-hidden="true" />
        </button>
        <strong class="category-text">{$selectedCollection}</strong>
        <button
            type="button"
            aria-label={$LL.a11y.compNextCollection()}
            class="hit-area-lg outline ml-2 selectCharacterButton"
            onclick={(event) => {
                event.preventDefault();
                selectRightCollection();
            }}
        >
            <IconChevronRight aria-hidden="true" />
        </button>
    {/if}
</section>
<div class="fixed bottom-0 w-full bg-(--k-card) border border-solid border-t border-b-0 border-x-0 border-(--k-border)">
    <section
        class="action container m-auto p-4 flex flex-col-reverse md:flex-row items-center space-y-2 md:space-y-0 md:space-x-4 justify-between"
    >
        {#if openedFromRoom}
            <Button
                variant="light"
                appearance="ghost"
                size="lg"
                class="w-full md:w-auto block selectCompanionSceneBackToOffice pointer-events-auto"
                onclick={(event) => {
                    event.preventDefault();
                    backToOffice();
                }}
            >
                {$LL.login.backToOffice()}
            </Button>
        {:else}
            <EntryBackButton screen="companion" {game} onleave={restoreCompanion} class="w-full md:w-auto" />
        {/if}
        <Button
            variant="light"
            appearance="ghost"
            size="lg"
            class="w-full md:w-1/2 block selectCompanionSceneFormBack pointer-events-auto"
            onclick={(event) => {
                event.preventDefault();
                noCompanion();
            }}
        >
            {$LL.companion.select.any()}
        </Button>
        <Button
            type="submit"
            variant="secondary"
            size="lg"
            class="w-full md:w-1/2 block selectCompanionSceneFormSubmit pointer-events-auto"
            onclick={(event) => {
                event.preventDefault();
                analyticsClient.trackAdminEvent("onboarding.companion_selected");
                selectCompanion();
            }}
        >
            {$LL.companion.select.continue()}
        </Button>
    </section>
</div>

<!--<form class="selectCompanionScene">-->
<!--    <section class="text-center">-->
<!--        <h2 class="text-white text-2xl">{$LL.companion.select.title()}</h2>-->
<!--        {#if $collectionsSizeStore > 1 && $selectedCollection}-->
<!--            <button-->
<!--                class="outline mr-2 selectCompanionCollectionButton selectCharacterButtonLeft"-->
<!--                onclick|preventDefault={selectLeftCollection}-->
<!--            >-->
<!--                &lt;-->
<!--            </button>-->
<!--            <strong class="category-text">{$selectedCollection}</strong>-->
<!--            <button-->
<!--                class="outline ml-2 selectCompanionCollectionButton selectCompanionButtonRight"-->
<!--                onclick|preventDefault={selectRightCollection}-->
<!--            >-->
<!--                &gt;-->
<!--            </button>-->
<!--        {/if}-->
<!--        <button class="outline selectCharacterButton selectCharacterButtonLeft" onclick|preventDefault={selectLeft}>-->
<!--            &lt;-->
<!--        </button>-->
<!--        <button class="outline selectCharacterButton selectCharacterButtonRight" onclick|preventDefault={selectRight}>-->
<!--            &gt;-->
<!--        </button>-->
<!--    </section>-->
<!--    <section class="action flex flex-row justify-center">-->
<!--        <button class="outline mr-2 selectCompanionSceneFormBack" onclick|preventDefault={noCompanion}-->
<!--            >{$LL.companion.select.any()}</button-->
<!--        >-->
<!--        <button-->
<!--            type="submit"-->
<!--            class="light ml-2 selectCompanionSceneFormSubmit"-->
<!--            onclick|preventDefault={() => analyticsClient.trackAdminEvent("onboarding.woka_selected")}-->
<!--            onclick|preventDefault={selectCompanion}>{$LL.companion.select.continue()}</button-->
<!--        >-->
<!--    </section>-->

<!--</form>-->
<style>
    button {
        pointer-events: auto;
    }
</style>
