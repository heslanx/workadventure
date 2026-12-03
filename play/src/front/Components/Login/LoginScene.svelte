<script lang="ts">
    import type { Game } from "../../Phaser/Game/Game";
    import type { LoginScene } from "../../Phaser/Login/LoginScene";
    import { LoginSceneName } from "../../Phaser/Login/LoginScene";
    import { MAX_USERNAME_LENGTH } from "../../Enum/EnvironmentVariable";
    import logoImg from "../images/konclui-logo.svg";
    import poweredByWorkAdventureImg from "../images/Powered_By_WorkAdventure_Big.png";
    import { gameManager } from "../../Phaser/Game/GameManager";
    import { LL, locale } from "../../../i18n/i18n-svelte";
    import { NameNotValidError, NameTooLongError } from "../../Exception/NameError";
    import Button from "../UI/Button.svelte";
    import EntryStepper from "../EntryFlow/EntryStepper.svelte";
    import { isOpenedFromRoom } from "../EntryFlow/entryFlowSession";
    import { loginSceneVisibleStore } from "../../Stores/LoginSceneStore";
    import { nameProblem } from "./nameValidation";

    interface Props {
        game: Game;
    }

    let { game }: Props = $props();

    let loginScene = $derived(game.scene.getScene(LoginSceneName) as LoginScene);

    // Opened from the office (the profile menu leaves the map for it) and not on the way in.
    const openedFromRoom = isOpenedFromRoom();

    // The same exit as the scene's own after a save (LoginScene.login), without saving: the name is left as it was.
    function backToOffice(): void {
        loginScene.scene.stop(LoginSceneName);
        gameManager.goToNextScene(LoginSceneName);
        loginScene.scene.remove(LoginSceneName);
        loginSceneVisibleStore.set(false);
    }

    function onKeydown(event: KeyboardEvent): void {
        if (event.key !== "Escape" || !openedFromRoom || event.defaultPrevented) return;
        event.preventDefault();
        backToOffice();
    }

    let name = $state(gameManager.getPlayerName() || "");
    // The member typed, or tried to continue: until then an empty field is a blank form, not a mistake.
    let touched = $state(false);
    // What the server or the scene said when continuing failed. It stays until the name changes.
    let serverError = $state("");
    let nameInput: HTMLInputElement | undefined = $state();
    let submitButton: HTMLElement | undefined = $state();

    let problem = $derived(nameProblem(name, MAX_USERNAME_LENGTH));
    // The one line next to the button: why it cannot continue, and what to do.
    let reasonText = $derived.by(() => {
        if (serverError !== "") return serverError;
        if (problem === "empty") return $LL.login.input.name.empty();
        if (problem === "tooLong") {
            return $LL.login.input.name.tooLong({ max: MAX_USERNAME_LENGTH, count: name.trim().length });
        }
        return "";
    });
    let reasonIsError = $derived(reasonText !== "" && (touched || serverError !== ""));
    let blocked = $derived(problem !== undefined);

    // A line that is announced each time it is set, also when the words are the same as the last time.
    let announcement = $state("");
    let announcementKey = $state(0);
    let lastAnnounced = "";
    function announce(text: string): void {
        announcement = text;
        announcementKey += 1;
        lastAnnounced = text;
    }
    $effect(() => {
        const text = reasonIsError ? reasonText : "";
        if (text !== "" && text !== lastAnnounced) announce(text);
        lastAnnounced = text;
    });

    // The button stays focusable while the name is not usable (aria-disabled, see Button). Pressing it, or Enter in
    // the field, takes the member back to the field and says why.
    function refuse(): void {
        touched = true;
        announce(reasonText);
        nameInput?.focus();
    }
    $effect(() => {
        const button = submitButton;
        if (button === undefined) return;
        const onPress = () => {
            if (blocked) refuse();
        };
        button.addEventListener("click", onPress);
        return () => button.removeEventListener("click", onPress);
    });

    let logo = gameManager.currentStartedRoom.loginSceneLogo ?? logoImg;
    let legals = gameManager.currentStartedRoom?.legals ?? {};

    const sceneBg = gameManager.currentStartedRoom.backgroundSceneImage;

    let legalStrings: string[] = [];
    if (legals?.termsOfUseUrl) {
        legalStrings.push(
            '<a href="' +
                encodeURI(legals.termsOfUseUrl) +
                '" target="_blank" class="text-white no-underline hover:underline bold hover:text-white">' +
                $LL.login.termsOfUse() +
                "</a>",
        );
    }
    if (legals?.privacyPolicyUrl) {
        legalStrings.push(
            '<a href="' +
                encodeURI(legals.privacyPolicyUrl) +
                '" target="_blank" class="text-white no-underline hover:underline bold hover:text-white">' +
                $LL.login.privacyPolicy() +
                "</a>",
        );
    }
    if (legals?.cookiePolicyUrl) {
        legalStrings.push(
            '<a href="' +
                encodeURI(legals.cookiePolicyUrl) +
                '" target="_blank" class="text-white no-underline hover:underline bold hover:text-white">' +
                $LL.login.cookiePolicy() +
                "</a>",
        );
    }

    let legalString: string | undefined = $state();
    if (legalStrings.length > 0) {
        if (Intl.ListFormat) {
            const formatter = new Intl.ListFormat($locale, { style: "long", type: "conjunction" });
            legalString = formatter.format(legalStrings);
        } else {
            // For old browsers
            legalString = legalStrings.join(", ");
        }
    }

    async function submit() {
        touched = true;
        serverError = "";
        if (blocked) {
            refuse();
            return;
        }

        try {
            await loginScene.login(name.trim());
        } catch (err) {
            if (err instanceof NameTooLongError) {
                serverError = $LL.login.input.name.tooLongError();
            } else if (err instanceof NameNotValidError) {
                serverError = $LL.login.input.name.notValidError();
            } else {
                serverError = $LL.login.genericError();
                throw err;
            }
        }
    }

    function getBackgroundColor() {
        if (!gameManager.currentStartedRoom) return undefined;
        return gameManager.currentStartedRoom.backgroundColor;
    }

    // A room's own color or image keeps its dimmed backdrop; without either, the page is the Konclui backdrop.
    const roomBackgroundColor = getBackgroundColor();

    /* eslint-disable svelte/no-at-html-tags */
</script>

<svelte:window onkeydown={onKeydown} />

<section class="self-center absolute z-30 top-0 text-center w-full">
    <img
        draggable="false"
        src={logo}
        alt={$LL.a11y.compRoomLogo()}
        class="main-logo inline mt-8 {gameManager.currentStartedRoom.loginSceneLogo
            ? 'max-h-[200px] object-cover'
            : ''}"
        style:width={logo === logoImg ? "160px" : "333px"}
    />
</section>

<form
    class="loginScene h-dvh flex flex-col items-center justify-center pointer-events-auto relative z-30"
    novalidate
    onsubmit={(event) => {
        event.preventDefault();
        submit().catch((error) => {
            console.error("Failed to submit login", error);
        });
    }}
>
    <div class="w-full sm:w-96 md:w-10/12 lg:w-1/2 xl:w-1/3 rounded mx-auto text-center p-8">
        <EntryStepper screen="name" {game} />
        <h1 class="m-0 mt-6 normal-case text-(--k-fg) text-xl font-bold leading-[1.2] tracking-[-0.01em]">
            {$LL.login.input.name.title()}
        </h1>
        <div class="mt-6 flex flex-col items-center text-center">
            <label for="login-name" class="text-sm font-semibold text-(--k-fg)">
                {$LL.login.input.name.label()}
            </label>
            <p id="login-name-hint" class="m-0 mt-1 text-xs text-(--k-fg-muted)">
                {$LL.login.input.name.hint()}
            </p>
            <!-- svelte-ignore a11y_autofocus -->
            <input
                id="login-name"
                type="text"
                name="fname"
                data-testid="loginSceneNameInput"
                autocomplete="nickname"
                class="w-full max-w-96 h-12 text-base text-center text-(--k-fg) bg-(--k-card) rounded-(--k-radius-menu) border border-solid mt-3 mb-0 focus:ring-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--k-accent) {reasonIsError
                    ? 'border-(--k-danger-text)'
                    : 'border-(--k-border-strong)'}"
                autofocus
                aria-invalid={reasonIsError}
                aria-describedby="login-name-hint login-name-reason"
                bind:this={nameInput}
                bind:value={name}
                oninput={() => {
                    touched = true;
                    serverError = "";
                }}
            />
            <!-- In normal flow with room for one line, so a message neither covers the field nor moves the button. -->
            <p
                id="login-name-reason"
                class="m-0 min-h-7 w-full pt-1 text-xs font-medium leading-normal not-italic {reasonIsError
                    ? 'text-(--k-danger-text)'
                    : 'text-(--k-fg-muted)'}"
                data-testid="login-name-reason"
            >
                {reasonText}
            </p>
            {#key announcementKey}
                {#if announcement !== ""}
                    <p class="sr-only" role="alert">{announcement}</p>
                {/if}
            {/key}
        </div>
        <section class="action flex h-fit justify-center m-0">
            <Button
                type="submit"
                disabled={blocked}
                disabledReasonId="login-name-reason"
                variant="secondary"
                bind:element={submitButton}
                class="w-full max-w-96 h-12 rounded-full text-base font-semibold text-center block loginSceneFormSubmit"
            >
                {$LL.login.continue()}
            </Button>
        </section>
        {#if openedFromRoom}
            <!-- The office is behind this page: a quiet way back to it, below the one main action. -->
            <button
                type="button"
                class="mt-3 inline-flex h-11 min-w-11 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent px-4 text-base font-semibold text-(--k-fg) hover:bg-(--k-hover) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--k-accent) loginSceneBackToOffice"
                data-testid="login-back-to-office"
                onclick={backToOffice}
            >
                {$LL.login.backToOffice()}
            </button>
        {/if}
        {#if legalString}
            <section class="terms-and-conditions h-fit text-center w-full">
                <p class="text-(--k-fg-muted) text-xs not-italic">
                    {@html $LL.login.terms({
                        links: legalString,
                    })}
                </p>
            </section>
        {/if}
    </div>
    {#if logo !== logoImg && gameManager.currentStartedRoom.showPoweredBy !== false}
        <section class="text-right flex powered-by justify-center items-end">
            <img
                draggable="false"
                src={poweredByWorkAdventureImg}
                alt={$LL.a11y.compPoweredByWorkAdventure()}
                class="h-14"
            />
        </section>
    {/if}
</form>
{#if roomBackgroundColor !== undefined || sceneBg}
    <div
        class="absolute left-0 top-0 w-full h-full z-20 bg-contrast opacity-80"
        style={roomBackgroundColor !== undefined ? `background-color: ${roomBackgroundColor};` : ""}
    ></div>
{:else}
    <div class="absolute left-0 top-0 w-full h-full z-20 bg-(image:--k-page-backdrop)"></div>
{/if}
{#if sceneBg}
    <div class="absolute left-0 top-0 w-full h-full bg-cover z-10" style="background-image: url('{sceneBg}');"></div>
{/if}
