<script lang="ts">
    import type { Game } from "../../Phaser/Game/Game";
    import type { LoginScene } from "../../Phaser/Login/LoginScene";
    import { LoginSceneName } from "../../Phaser/Login/LoginScene";
    import { MAX_USERNAME_LENGTH } from "../../Enum/EnvironmentVariable";
    import logoImg from "../images/logo.svg";
    import poweredByWorkAdventureImg from "../images/Powered_By_WorkAdventure_Big.png";
    import bgMap from "../images/map-exemple.webp";
    import { gameManager } from "../../Phaser/Game/GameManager";
    import { LL, locale } from "../../../i18n/i18n-svelte";
    import { NameNotValidError, NameTooLongError } from "../../Exception/NameError";
    import Button from "../UI/Button.svelte";

    interface Props {
        game: Game;
    }

    let { game }: Props = $props();

    let loginScene = $derived(game.scene.getScene(LoginSceneName) as LoginScene);

    const nameInputId = $props.id();
    const nameHintId = `${nameInputId}-hint`;
    const nameErrorId = `${nameInputId}-error`;

    let nameInput: HTMLInputElement | undefined = $state();
    let name = $state(gameManager.getPlayerName() || "");
    // The empty-name error waits for a first submission; an overlong name is reported as soon as it is typed.
    let submitAttempted = $state(false);
    // A refused name marks the field invalid; any other failure keeps the field valid but stays visible.
    let submitFailure: { kind: "field" | "operational"; message: string } | undefined = $state();
    let pending = $state(false);

    // Same length semantics as LoginScene.login, which receives the trimmed draft.
    let nameLength = $derived(name.trim().length);
    let isNameTooLong = $derived(nameLength > MAX_USERNAME_LENGTH);
    let draftError = $derived.by(() => {
        if (isNameTooLong) return $LL.login.input.name.tooLongError({ max: MAX_USERNAME_LENGTH });
        if (submitAttempted && nameLength === 0) return $LL.login.input.name.empty();
        return "";
    });
    let nameError = $derived(draftError || submitFailure?.message || "");
    let nameInvalid = $derived(draftError !== "" || submitFailure?.kind === "field");

    let logo = gameManager.currentStartedRoom.loginSceneLogo ?? logoImg;
    let legals = gameManager.currentStartedRoom?.legals ?? {};

    const sceneBg = gameManager.currentStartedRoom.backgroundSceneImage ?? bgMap;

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
        submitAttempted = true;
        if (draftError !== "") {
            nameInput?.focus();
            return;
        }

        // A server error belongs to the previous attempt; retrying the same draft must reach login again.
        submitFailure = undefined;
        pending = true;
        try {
            await loginScene.login(name.trim());
        } catch (err) {
            if (err instanceof NameTooLongError) {
                submitFailure = {
                    kind: "field",
                    message: $LL.login.input.name.tooLongError({ max: MAX_USERNAME_LENGTH }),
                };
            } else if (err instanceof NameNotValidError) {
                submitFailure = { kind: "field", message: $LL.login.input.name.notValidError() };
            } else {
                submitFailure = { kind: "operational", message: $LL.login.genericError() };
                throw err;
            }
        } finally {
            pending = false;
            if (submitFailure !== undefined) nameInput?.focus();
        }
    }

    function getBackgroundColor() {
        if (!gameManager.currentStartedRoom) return undefined;
        return gameManager.currentStartedRoom.backgroundColor;
    }

    /* eslint-disable svelte/no-at-html-tags */
</script>

{#snippet pendingIcon()}
    <span
        aria-hidden="true"
        data-testid="loginScenePending"
        class="inline-block w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin"
    ></span>
{/snippet}

<section class="self-center absolute z-30 top-0 text-center w-full">
    <img
        draggable="false"
        src={logo}
        alt={$LL.a11y.compRoomLogo()}
        class="main-logo inline mt-8 {gameManager.currentStartedRoom.loginSceneLogo
            ? 'max-h-[200px] object-cover'
            : ''}"
        style="width: 333px;"
    />
</section>

<form
    class="loginScene h-dvh flex flex-col items-center justify-center pointer-events-auto relative z-30"
    onsubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        submit().catch((error) => {
            console.error("Failed to submit login", error);
        });
    }}
>
    <div class="w-full sm:w-96 md:w-10/12 lg:w-1/2 xl:w-1/3 rounded mx-auto text-center p-8">
        <section class="w-full max-w-96 mx-auto flex h-fit flex-col justify-center items-stretch mb-0">
            <label for={nameInputId} class="text-white text-lg bold">
                {$LL.login.input.name.placeholder()}
            </label>
            <!-- svelte-ignore a11y_autofocus -->
            <input
                bind:this={nameInput}
                id={nameInputId}
                type="text"
                name="fname"
                data-testid="loginSceneNameInput"
                placeholder={$LL.login.input.name.placeholder()}
                class="w-full min-h-12 py-2 text text-center bg-contrast rounded-md border border-solid {nameInvalid
                    ? 'border-danger-400'
                    : 'border-white/60'} mt-4 mb-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                autofocus
                readonly={pending}
                bind:value={name}
                oninput={() => {
                    submitFailure = undefined;
                }}
                aria-invalid={nameInvalid ? "true" : undefined}
                aria-describedby={nameError !== "" ? `${nameHintId} ${nameErrorId}` : nameHintId}
            />
            <p
                id={nameHintId}
                data-testid="loginSceneNameCount"
                class="text-sm pt-2 mb-0 text-end {isNameTooLong ? 'text-danger-400' : 'text-white/80'}"
            >
                {$LL.login.input.name.characterCount({ count: nameLength, max: MAX_USERNAME_LENGTH })}
            </p>
            {#if nameError !== ""}
                <p id={nameErrorId} class="err text-sm text-danger-400 pt-1 mb-0" role="alert">
                    {nameError}
                </p>
            {/if}
            <Button
                type="submit"
                variant="secondary"
                size="lg"
                aria-busy={pending || undefined}
                icon={pending ? pendingIcon : undefined}
                class="mt-4 w-full min-w-0 h-auto min-h-12 py-2 whitespace-normal break-words bold text-center block loginSceneFormSubmit [&_.btn-label]:whitespace-normal [&_.btn-label]:break-words"
            >
                {pending ? $LL.messageScreen.connecting() : $LL.login.continue()}
            </Button>
        </section>
        {#if legalString}
            <section class="terms-and-conditions h-fit text-center w-full">
                <p class="text-white text-xs italic opacity-70">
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
<div
    class="absolute left-0 top-0 w-full h-full z-20 bg-contrast opacity-80"
    style={getBackgroundColor() != undefined ? `background-color: ${getBackgroundColor()};` : ""}
></div>
<div class="absolute left-0 top-0 w-full h-full bg-cover z-10" style="background-image: url('{sceneBg}');"></div>
