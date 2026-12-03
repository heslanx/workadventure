/** What the heading of the people section says about how many are online. */
export type OnlineHeading =
    | { readonly kind: "count"; readonly count: number }
    /** The list is on its way, and so is the number: the heading says only what it counts. */
    | { readonly kind: "loading" }
    /** The number did not come. It says so, and never a zero: zero would be a false count. */
    | { readonly kind: "unavailable" };

/**
 * The heading from the world's count, which is 0 while it is not known (the player is always online, so a real count is at
 * least 1), and from what the list is doing.
 */
export function onlineHeading(input: {
    readonly count: number;
    readonly phase: "loading" | "unavailable" | "ready";
}): OnlineHeading {
    if (input.count > 0) return { kind: "count", count: input.count };
    return input.phase === "loading" ? { kind: "loading" } : { kind: "unavailable" };
}
