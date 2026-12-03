import type * as Phaser from "phaser";
import { gameManager, GameSceneNotFoundError } from "../../Phaser/Game/GameManager";
import { EnableCameraScene, EnableCameraSceneName } from "../../Phaser/Login/EnableCameraScene";
import { LoginScene, LoginSceneName } from "../../Phaser/Login/LoginScene";
import { SelectCharacterScene, SelectCharacterSceneName } from "../../Phaser/Login/SelectCharacterScene";
import { SelectCompanionScene, SelectCompanionSceneName } from "../../Phaser/Login/SelectCompanionScene";
import { loginSceneVisibleStore } from "../../Stores/LoginSceneStore";
import { enableCameraSceneVisibilityStore } from "../../Stores/MediaStore";
import { selectCharacterSceneVisibleStore } from "../../Stores/SelectCharacterStore";
import { selectCompanionSceneVisibleStore } from "../../Stores/SelectCompanionStore";
import type { EntryScreen, EntryStep } from "./entryFlow";
import { entryScreens, entryStep } from "./entryFlow";

/**
 * The way into the office, as one session of the page: which screens it shows (entryFlow.ts) and the move back from
 * one screen to the one before. The scenes stay what they were; this only runs the one before again.
 */

/** The part of Phaser's scene manager this module uses (`game.scene`). */
export interface EntrySceneManager {
    getScene(key: string): unknown;
    add(key: string, scene: Phaser.Scene, autoStart: boolean): unknown;
    run(key: string): unknown;
    stop(key: string): unknown;
}

interface EntryScreenScene {
    sceneName: string;
    create(): Phaser.Scene;
    /** The flag GameOverlay reads to draw the screen. The scene sets it again in its own `create()`. */
    hide(): void;
}

// Built when it is read, not when the module loads: the scene modules and this one reach each other through the
// game manager, and a name read too early would not exist yet.
const screenScenes = (): Record<EntryScreen, EntryScreenScene> => ({
    name: {
        sceneName: LoginSceneName,
        create: () => new LoginScene(),
        hide: () => loginSceneVisibleStore.set(false),
    },
    avatar: {
        sceneName: SelectCharacterSceneName,
        create: () => new SelectCharacterScene(),
        hide: () => selectCharacterSceneVisibleStore.set(false),
    },
    companion: {
        sceneName: SelectCompanionSceneName,
        create: () => new SelectCompanionScene(),
        hide: () => selectCompanionSceneVisibleStore.set(false),
    },
    camera: {
        sceneName: EnableCameraSceneName,
        create: () => new EnableCameraScene(),
        hide: () => enableCameraSceneVisibilityStore.hideEnableCameraScene(),
    },
});

let plan: EntryScreen[] | undefined;
let sceneManager: EntrySceneManager | undefined;

/**
 * Whether the screen was opened from inside the office (the profile menu or the settings leave the map for it) and
 * not on the way in. A game scene exists only in the first case.
 */
export function isOpenedFromRoom(): boolean {
    try {
        gameManager.getCurrentGameScene();
        return true;
    } catch (error) {
        if (error instanceof GameSceneNotFoundError) {
            return false;
        }
        throw error;
    }
}

/**
 * Called by every entry screen when it appears. The first screen fixes the plan of the session from what is known then
 * (`GameManager.goToNextScene` decides the same way); the others read it. Returns where `screen` stands, or undefined
 * when there is nothing to show: the screen was opened from the office, or this session does not plan it.
 */
export function joinEntryFlow(screen: EntryScreen, game?: { scene: EntrySceneManager }): EntryStep | undefined {
    if (isOpenedFromRoom()) {
        return undefined;
    }
    if (game !== undefined) {
        sceneManager = game.scene;
    }
    plan ??= entryScreens({
        first: screen,
        hasAvatar: (gameManager.getCharacterTextureIds() ?? []).length > 0,
        skipCameraPage: gameManager.currentStartedRoom.skipCameraPage === true,
    });
    return entryStep(plan, screen);
}

function transitionToEntryStep(from: EntryScreen, target: EntryScreen, scenesManager: EntrySceneManager): void {
    const scenes = screenScenes();
    const left = scenes[from];
    const destination = scenes[target];
    left.hide();
    scenesManager.stop(left.sceneName);
    // The login scene removes itself when it is done; the others stay registered.
    if (!scenesManager.getScene(destination.sceneName)) {
        scenesManager.add(destination.sceneName, destination.create(), false);
    }
    scenesManager.run(destination.sceneName);
}

/**
 * Jumps directly back from `from` to any earlier `target` screen in this session's plan.
 * Rejects forward, same-step, or out-of-plan targets and screens opened from inside an office.
 */
export function goToStepInEntryFlow(
    from: EntryScreen,
    target: EntryScreen,
    options?: { scene?: EntrySceneManager },
): boolean {
    const activeManager = options?.scene ?? sceneManager;
    if (plan === undefined || activeManager === undefined) {
        return false;
    }
    const fromIndex = plan.indexOf(from);
    const targetIndex = plan.indexOf(target);
    if (fromIndex < 0 || targetIndex < 0 || targetIndex >= fromIndex) {
        return false;
    }
    transitionToEntryStep(from, target, activeManager);
    return true;
}

/**
 * Leaves `from` for the screen before it. What the member typed or chose is already saved where the scene reads it
 * (the name, the avatar, the companion), so the screen before shows it again. The scene left is stopped, not put to
 * sleep: running it again calls `create()`, which raises its flag. Returns false when there is no screen before.
 */
export function goBackInEntryFlow(from: EntryScreen): boolean {
    const target = plan === undefined ? undefined : entryStep(plan, from)?.previous;
    if (target === undefined) {
        return false;
    }
    return goToStepInEntryFlow(from, target);
}

/** The session is over (the member enters the office): the next one plans again. */
export function endEntryFlow(): void {
    plan = undefined;
    sceneManager = undefined;
}
