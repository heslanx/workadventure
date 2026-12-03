/**
 * The screens a member crosses on the way into the office, and which of them this session will really show.
 *
 * Pure on purpose: the step count of the indicator and the target of every Back control come from here, so they can
 * never disagree with each other. The rules mirror `GameManager.init` (the first screen) and
 * `GameManager.goToNextScene` (every screen after it); keep the three in step.
 */

export type EntryScreen = "name" | "avatar" | "companion" | "camera";

export interface EntryFacts {
    /** The screen this session starts on: `GameManager.init` picks it, and the rest of the session follows from it. */
    first: EntryScreen;
    /** Character textures are already chosen. Only read when the session starts on the name screen. */
    hasAvatar: boolean;
    /** The room skips the camera and microphone page (`skipCameraPage`). */
    skipCameraPage: boolean;
}

export interface EntryStep {
    /** Position of the screen, from 1. */
    number: number;
    total: number;
    /** The screen to return to; undefined on the first screen of the session. */
    previous: EntryScreen | undefined;
    /** Every screen of the session, in order: the indicator names one segment after each. */
    screens: readonly EntryScreen[];
}

/**
 * The ordered screens of a session.
 *
 * - Name first: the avatar follows only while no avatar is chosen (`goToNextScene` after the login scene).
 * - Avatar or companion first: nothing before them. The companion screen is never reached from another screen, it only
 *   starts a session (a saved companion the server cannot find).
 * - The camera and microphone page closes every session, unless the room skips it.
 */
export function entryScreens(facts: EntryFacts): EntryScreen[] {
    const screens: EntryScreen[] = [facts.first];
    if (facts.first === "name" && !facts.hasAvatar) {
        screens.push("avatar");
    }
    if (facts.first !== "camera" && !facts.skipCameraPage) {
        screens.push("camera");
    }
    return screens;
}

/** Where `screen` stands in `screens`, or undefined when this session does not show it. */
export function entryStep(screens: readonly EntryScreen[], screen: EntryScreen): EntryStep | undefined {
    const index = screens.indexOf(screen);
    if (index < 0) {
        return undefined;
    }
    return { number: index + 1, total: screens.length, previous: screens[index - 1], screens };
}
