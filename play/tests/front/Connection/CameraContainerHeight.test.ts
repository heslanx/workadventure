// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { localUserStore } from "../../../src/front/Connection/LocalUserStore";

describe("camera container height", () => {
    beforeEach(() => {
        localStorage.clear();
    });

    it("starts with a compact height when no preference is saved", () => {
        expect(localUserStore.getCameraContainerHeight()).toBe(0.15);
    });

    it("keeps a user's chosen height", () => {
        localUserStore.setCameraContainerHeight(0.6);
        expect(localUserStore.getCameraContainerHeight()).toBe(0.6);
    });
});
