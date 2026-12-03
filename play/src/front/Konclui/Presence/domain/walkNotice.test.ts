import { describe, expect, it } from "vitest";
import { walkNoticeText, type WalkNotice } from "./walkNotice";

describe("walkNoticeText", () => {
    it.each([
        [{ kind: "asking", name: "Ana" }, "finding"],
        [{ kind: "going", name: "Ana" }, "going"],
        [{ kind: "failed", name: "Ana", reason: "notFound" }, "goNotFound"],
        [{ kind: "failed", name: "Ana", reason: "notStarted" }, "goNotStarted"],
        [{ kind: "failed", name: "Ana", reason: "unsent" }, "goFailed"],
    ] as const satisfies readonly (readonly [WalkNotice, string])[])("says %j with %s", (notice, key) => {
        expect(walkNoticeText(notice)).toBe(key);
    });

    it("narrows the union by kind: only a failed notice has a reason", () => {
        const notice: WalkNotice = { kind: "failed", name: "Ana", reason: "unsent" };

        // Reading `reason` after a test of `kind` is what the panel's text does; it compiles only when the union has one
        // member per kind (svelte-check), and it must hold at run time as well.
        const reason = notice.kind === "failed" ? notice.reason : undefined;

        expect(reason).toBe("unsent");
    });
});
