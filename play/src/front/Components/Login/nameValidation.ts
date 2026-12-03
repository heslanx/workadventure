/**
 * What is wrong with the name typed so far, if anything. The scene checks the same two things when the member
 * continues (`LoginScene.login`), so the screen can say it while the member types and not after a round trip.
 */
export type NameProblem = "empty" | "tooLong";

export function nameProblem(typed: string, maxLength: number): NameProblem | undefined {
    const name = typed.trim();
    if (name === "") {
        return "empty";
    }
    if (name.length > maxLength) {
        return "tooLong";
    }
    return undefined;
}
