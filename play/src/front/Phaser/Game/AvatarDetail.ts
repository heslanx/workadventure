/**
 * The detail budget of a crowd: how many remote avatars the scene draws in full. The others are drawn as dots (see
 * AvatarDotLayer), so a whole-map view of a thousand people costs about what a view of a hundred does.
 *
 * This file holds the decision only. It reads no scene and no clock, so the same inputs give the same answer.
 */

/**
 * On by default since the 2026-11-22 run (Chrome, Apple M1 Max, WebGL2, 999 walking synthetic players): with this budget,
 * the zero-work states and the bake on, no frame interval went above 16.8 ms. `localStorage["avatarDetailBudget"]` set
 * to "0" turns it off, set to "1" turns it on if this constant is ever false. A storage that cannot be read leaves the
 * constant in charge. Independent of `avatarZeroWork` and `avatarBake`.
 */
export const AVATAR_DETAIL_BUDGET_ENABLED = true;
export const AVATAR_DETAIL_STORAGE_KEY = "avatarDetailBudget";

/** How many remote avatars in the camera view stay full. Below it, nothing changes. */
export const AVATAR_DETAIL_BUDGET = 80;

/**
 * A full avatar keeps its place unless another one is this much closer (as a ratio of distances), so that two avatars
 * at about the same distance at the edge of the budget do not swap at every recompute.
 */
export const DETAIL_HYSTERESIS_RATIO = 1.25;
const HYSTERESIS_SQ = DETAIL_HYSTERESIS_RATIO * DETAIL_HYSTERESIS_RATIO;

/** Below this zoom modifier, the name tags are hidden, as one write on their layer. */
export const NAME_TAGS_MIN_ZOOM_MODIFIER = 0.65;

/** Recompute this often while nothing else asks for it: the player and the crowd move. */
export const DETAIL_RECOMPUTE_INTERVAL_MS = 250;
/** Recompute this long after the zoom last changed. */
export const DETAIL_ZOOM_SETTLE_MS = 150;

export type AvatarDetailLevel = "full" | "dot";

/** One remote avatar, as the budget sees it. */
export interface DetailCandidate<K> {
    readonly key: K;
    /** The squared distance to the local player, in world pixels. */
    readonly distanceSq: number;
    /** Whether it is in the camera view, i.e. not culled. */
    readonly inView: boolean;
    /** Hovered, followed or in the player's bubble: it stays full whatever the budget. */
    readonly pinned: boolean;
}

/** Reusable heap buffers for `chooseFullDetailInto` so periodic recomputes allocate nothing. */
export interface DetailWorkspace<K> {
    readonly heapKeys: K[];
    readonly heapInView: boolean[];
    readonly heapRank: number[];
    readonly heapOrder: number[];
}

export function createDetailWorkspace<K>(): DetailWorkspace<K> {
    return {
        heapKeys: [],
        heapInView: [],
        heapRank: [],
        heapOrder: [],
    };
}

function isCandidateBetter(
    aInView: boolean,
    aRank: number,
    aOrder: number,
    bInView: boolean,
    bRank: number,
    bOrder: number,
): boolean {
    if (aInView !== bInView) {
        return aInView;
    }
    if (aRank !== bRank) {
        return aRank < bRank;
    }
    return aOrder < bOrder;
}

/**
 * Selects the top `budget` avatars into `outFull` using a bounded max-heap of size `budget - pinnedCount` (`O(N log K)`),
 * preserving exact ordering and tie-breaking of a full stable sort while avoiding heap/array allocations.
 */
export function chooseFullDetailInto<K>(
    candidates: readonly DetailCandidate<K>[],
    candidateCount: number,
    previousFull: ReadonlySet<K>,
    budget: number,
    outFull: Set<K>,
    workspace: DetailWorkspace<K>,
): Set<K> {
    outFull.clear();
    for (let i = 0; i < candidateCount; i++) {
        const candidate = candidates[i];
        if (candidate.pinned) {
            outFull.add(candidate.key);
        }
    }

    const remaining = budget - outFull.size;
    if (remaining <= 0) {
        return outFull;
    }

    if (candidateCount <= budget) {
        for (let i = 0; i < candidateCount; i++) {
            const candidate = candidates[i];
            if (!candidate.pinned) {
                outFull.add(candidate.key);
            }
        }
        return outFull;
    }

    const { heapKeys, heapInView, heapRank, heapOrder } = workspace;
    let heapSize = 0;

    for (let i = 0; i < candidateCount; i++) {
        const candidate = candidates[i];
        if (candidate.pinned) {
            continue;
        }
        const rank = previousFull.has(candidate.key) ? candidate.distanceSq / HYSTERESIS_SQ : candidate.distanceSq;
        const inView = candidate.inView;

        if (heapSize < remaining) {
            let idx = heapSize++;
            while (idx > 0) {
                const parent = (idx - 1) >> 1;
                // Max-heap: worst candidate stays at index 0.
                if (isCandidateBetter(heapInView[parent], heapRank[parent], heapOrder[parent], inView, rank, i)) {
                    heapKeys[idx] = heapKeys[parent];
                    heapInView[idx] = heapInView[parent];
                    heapRank[idx] = heapRank[parent];
                    heapOrder[idx] = heapOrder[parent];
                    idx = parent;
                } else {
                    break;
                }
            }
            heapKeys[idx] = candidate.key;
            heapInView[idx] = inView;
            heapRank[idx] = rank;
            heapOrder[idx] = i;
        } else if (isCandidateBetter(inView, rank, i, heapInView[0], heapRank[0], heapOrder[0])) {
            let idx = 0;
            while (true) {
                const left = (idx << 1) + 1;
                if (left >= heapSize) {
                    break;
                }
                const right = left + 1;
                let worstChild = left;
                if (
                    right < heapSize &&
                    isCandidateBetter(
                        heapInView[left],
                        heapRank[left],
                        heapOrder[left],
                        heapInView[right],
                        heapRank[right],
                        heapOrder[right],
                    )
                ) {
                    worstChild = right;
                }
                if (
                    isCandidateBetter(
                        inView,
                        rank,
                        i,
                        heapInView[worstChild],
                        heapRank[worstChild],
                        heapOrder[worstChild],
                    )
                ) {
                    heapKeys[idx] = heapKeys[worstChild];
                    heapInView[idx] = heapInView[worstChild];
                    heapRank[idx] = heapRank[worstChild];
                    heapOrder[idx] = heapOrder[worstChild];
                    idx = worstChild;
                } else {
                    break;
                }
            }
            heapKeys[idx] = candidate.key;
            heapInView[idx] = inView;
            heapRank[idx] = rank;
            heapOrder[idx] = i;
        }
    }

    // Sort the kept top `heapSize` (<= budget) elements in-place from best to worst via heapsort
    // so `outFull` preserves exact rank-sorted insertion order with zero extra allocations.
    for (let end = heapSize - 1; end > 0; end--) {
        const bestKey = heapKeys[0];
        const bestInView = heapInView[0];
        const bestRank = heapRank[0];
        const bestOrder = heapOrder[0];

        const incomingKey = heapKeys[end];
        const incomingInView = heapInView[end];
        const incomingRank = heapRank[end];
        const incomingOrder = heapOrder[end];

        heapKeys[end] = bestKey;
        heapInView[end] = bestInView;
        heapRank[end] = bestRank;
        heapOrder[end] = bestOrder;

        let idx = 0;
        while (true) {
            const left = (idx << 1) + 1;
            if (left >= end) {
                break;
            }
            const right = left + 1;
            let worstChild = left;
            if (
                right < end &&
                isCandidateBetter(
                    heapInView[left],
                    heapRank[left],
                    heapOrder[left],
                    heapInView[right],
                    heapRank[right],
                    heapOrder[right],
                )
            ) {
                worstChild = right;
            }
            if (
                isCandidateBetter(
                    incomingInView,
                    incomingRank,
                    incomingOrder,
                    heapInView[worstChild],
                    heapRank[worstChild],
                    heapOrder[worstChild],
                )
            ) {
                heapKeys[idx] = heapKeys[worstChild];
                heapInView[idx] = heapInView[worstChild];
                heapRank[idx] = heapRank[worstChild];
                heapOrder[idx] = heapOrder[worstChild];
                idx = worstChild;
            } else {
                break;
            }
        }
        heapKeys[idx] = incomingKey;
        heapInView[idx] = incomingInView;
        heapRank[idx] = incomingRank;
        heapOrder[idx] = incomingOrder;
    }

    for (let i = 0; i < heapSize; i++) {
        outFull.add(heapKeys[i]);
    }
    return outFull;
}

/**
 * The avatars that stay full.
 *
 * The pinned avatars are always full. Then, up to `budget` avatars in all, the avatars in the view nearest the player,
 * then the nearest outside it (so that they are full when they walk in, if the view leaves room). Everyone else is a
 * dot. So with at most `budget` avatars in the view, every one of them is full, as without a budget.
 *
 * An avatar that was full (`previousFull`) ranks as if it were DETAIL_HYSTERESIS_RATIO times closer than it is.
 */
export function chooseFullDetail<K>(
    candidates: readonly DetailCandidate<K>[],
    previousFull: ReadonlySet<K>,
    budget: number = AVATAR_DETAIL_BUDGET,
): Set<K> {
    return chooseFullDetailInto(
        candidates,
        candidates.length,
        previousFull,
        budget,
        new Set<K>(),
        createDetailWorkspace<K>(),
    );
}

/** Whether the detail budget is on: the constant, unless this browser's storage says "0" (off) or "1" (on). */
export function isAvatarDetailBudgetEnabled(storage: Pick<Storage, "getItem"> | undefined = globalStorage()): boolean {
    try {
        const value = storage?.getItem(AVATAR_DETAIL_STORAGE_KEY);
        if (value === "1") return true;
        if (value === "0") return false;
    } catch {
        // Storage can be blocked; the constant decides.
    }
    return AVATAR_DETAIL_BUDGET_ENABLED;
}

function globalStorage(): Storage | undefined {
    try {
        return typeof localStorage === "undefined" ? undefined : localStorage;
    } catch {
        return undefined;
    }
}
