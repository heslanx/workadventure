/** Why a walk did not happen: the request could not be sent, or one of the outcomes that are not a walk. */
export type WalkFailure = "unsent" | "notFound" | "notStarted";

/**
 * What the panel says about the last walk it asked for. "asking" stays until the scene reports; "going" is said only once
 * the player walks, and fades, as the walk itself is on the map; "failed" stays until the next walk, as it asks for an
 * action.
 *
 * One member per kind, so that a test of `kind` narrows the union: only the failed one has a `reason`.
 */
export type WalkNotice =
    | { readonly kind: "asking"; readonly name: string }
    | { readonly kind: "going"; readonly name: string }
    | { readonly kind: "failed"; readonly name: string; readonly reason: WalkFailure };

/** The text a notice is said in, by the key of `konclui.peopleList`: the component only fills in the name. */
export type WalkNoticeText = "finding" | "going" | "goNotFound" | "goNotStarted" | "goFailed";

export function walkNoticeText(notice: WalkNotice): WalkNoticeText {
    switch (notice.kind) {
        case "asking":
            return "finding";
        case "going":
            return "going";
        case "failed":
            switch (notice.reason) {
                case "notFound":
                    return "goNotFound";
                case "notStarted":
                    return "goNotStarted";
                case "unsent":
                    return "goFailed";
                default: {
                    const unreachable: never = notice.reason;
                    throw new Error(`Unhandled reason: ${String(unreachable)}`);
                }
            }
        default: {
            const unreachable: never = notice;
            throw new Error(`Unhandled notice: ${JSON.stringify(unreachable)}`);
        }
    }
}
