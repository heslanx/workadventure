import * as Phaser from "phaser";
import { ErrorApiData } from "@workadventure/messages";
import { asError } from "catch-unknown";
import { gameManager } from "../Game/GameManager";
import { waScaleManager } from "../Services/WaScaleManager";
import { ReconnectingTextures } from "../Reconnecting/ReconnectingScene";
import { errorScreenStore } from "../../Stores/ErrorScreenStore";
import { localeDetector } from "../../Utils/locales";
import { installChunkLoadRecovery } from "../../Utils/chunkLoadRecovery";
import { baseLocale } from "../../../i18n/i18n-util";
import { loadLocaleAsync } from "../../../i18n/i18n-util.async";
import { setLocale } from "../../../i18n/i18n-svelte";

export const EntrySceneName = "EntryScene";

/**
 * The EntryScene is not a real scene. It is the first scene loaded and is only used to initialize the gameManager
 * and to route to the next correct scene.
 */
export class EntryScene extends Phaser.Scene {
    constructor() {
        super({
            key: EntrySceneName,
        });
    }

    // From the very start, let's preload images used in the ReconnectingScene.
    preload() {
        // Note: arcade.png from the Phaser 3 examples at: https://github.com/photonstorm/phaser3-examples/tree/master/public/assets/fonts/bitmap
        this.load.bitmapFont(ReconnectingTextures.mainFont, "resources/fonts/arcade.png", "resources/fonts/arcade.xml");
        this.load.spritesheet("cat", "resources/characters/pipoya/Cat 01-1.png", { frameWidth: 32, frameHeight: 32 });
    }

    create() {
        // Before the first lazy part (the locale) loads: a tab left open across a deploy asks for files that are gone.
        installChunkLoadRecovery();
        this.loadLocale();
    }

    private loadLocale(): void {
        localeDetector()
            .then(() => {
                gameManager
                    .init(this.scene)
                    .then((nextSceneName) => {
                        this.waitPluginLoad()
                            .then(() => {
                                // Let's rescale before starting the game
                                // We can do it at this stage.
                                waScaleManager.applyNewSize();
                                this.scene.start(nextSceneName);
                            })
                            .catch((e) => {
                                // Nobody awaits this chain: a rethrow here was an unhandled rejection and a blank page.
                                errorScreenStore.setException(
                                    new Error("Error while waiting plugin load! " + asError(e).message, { cause: e }),
                                );
                            });
                    })
                    .catch((err) => {
                        const errorType = ErrorApiData.safeParse(err?.response?.data);
                        if (errorType.success) {
                            if (errorType.data.type === "redirect") {
                                window.location.assign(errorType.data.urlToRedirect);
                            } else errorScreenStore.setError(err?.response?.data);
                        } else {
                            errorScreenStore.setException(err);
                        }
                    });
            })
            .catch((e) => {
                this.showLocaleError(e).catch((error) => console.error("Cannot show the locale error", error));
            });
    }

    /**
     * The wanted locale did not load (offline blip, or a hashed chunk gone after a deploy). The error screen takes its
     * text from the loaded locale, so the base one is tried first. The failure is logged by setException.
     */
    private async showLocaleError(e: unknown): Promise<void> {
        try {
            await loadLocaleAsync(baseLocale);
            setLocale(baseLocale);
        } catch (fallbackError) {
            console.error("Cannot load the base locale for the error screen", fallbackError);
        }
        errorScreenStore.setException(new Error("Cannot load locale! " + asError(e).message, { cause: e }));
    }

    /**
     * Due to a bug, the rexAwait plugin sometimes does not finish to load in Webkit when the scene is started.
     * This function wait for the plugin to be loaded before starting to load resources.
     */
    private async waitPluginLoad(): Promise<void> {
        return new Promise((resolve) => {
            const check = () => {
                //eslint-disable-next-line @typescript-eslint/no-explicit-any
                if ((this.load as any).rexAwait) {
                    resolve();
                } else {
                    setTimeout(check, 100);
                }
            };
            check();
        });
    }
}
