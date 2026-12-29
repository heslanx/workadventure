import { afterEach, describe, expect, it, vi } from "vitest";
import { MathUtils } from "./MathUtils";

describe("MathUtils", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("isBetween", () => {
    it("returns true when value is inside [min, max] including boundaries", () => {
      expect(MathUtils.isBetween(5, 0, 10)).toBe(true);
      expect(MathUtils.isBetween(0, 0, 10)).toBe(true);
      expect(MathUtils.isBetween(10, 0, 10)).toBe(true);
      expect(MathUtils.isBetween(-5, -10, -1)).toBe(true);
    });

    it("returns false when value is outside [min, max] or NaN", () => {
      expect(MathUtils.isBetween(-1, 0, 10)).toBe(false);
      expect(MathUtils.isBetween(11, 0, 10)).toBe(false);
      expect(MathUtils.isBetween(Number.NaN, 0, 10)).toBe(false);
    });
  });

  describe("isOverlappingWithRectangle", () => {
    const rect = { x: 10, y: 20, width: 30, height: 40 };

    it("returns true for points inside or on the boundary", () => {
      expect(MathUtils.isOverlappingWithRectangle({ x: 25, y: 35 }, rect)).toBe(
        true,
      );
      expect(MathUtils.isOverlappingWithRectangle({ x: 10, y: 20 }, rect)).toBe(
        true,
      );
      expect(MathUtils.isOverlappingWithRectangle({ x: 40, y: 60 }, rect)).toBe(
        true,
      );
    });

    it("returns false for points outside the rectangle", () => {
      expect(MathUtils.isOverlappingWithRectangle({ x: 9, y: 35 }, rect)).toBe(
        false,
      );
      expect(MathUtils.isOverlappingWithRectangle({ x: 41, y: 35 }, rect)).toBe(
        false,
      );
      expect(MathUtils.isOverlappingWithRectangle({ x: 25, y: 19 }, rect)).toBe(
        false,
      );
      expect(MathUtils.isOverlappingWithRectangle({ x: 25, y: 61 }, rect)).toBe(
        false,
      );
    });
  });

  describe("doRectanglesOverlap", () => {
    const r1 = { x: 0, y: 0, width: 10, height: 10 };

    it("returns true for overlapping or nested rectangles", () => {
      expect(
        MathUtils.doRectanglesOverlap(r1, {
          x: 5,
          y: 5,
          width: 10,
          height: 10,
        }),
      ).toBe(true);
      expect(
        MathUtils.doRectanglesOverlap(r1, { x: 2, y: 2, width: 4, height: 4 }),
      ).toBe(true);
    });

    it("returns false for touching edges or disjoint rectangles", () => {
      expect(
        MathUtils.doRectanglesOverlap(r1, {
          x: 10,
          y: 0,
          width: 10,
          height: 10,
        }),
      ).toBe(false);
      expect(
        MathUtils.doRectanglesOverlap(r1, {
          x: 0,
          y: 10,
          width: 10,
          height: 10,
        }),
      ).toBe(false);
      expect(
        MathUtils.doRectanglesOverlap(r1, {
          x: 20,
          y: 20,
          width: 5,
          height: 5,
        }),
      ).toBe(false);
    });
  });

  describe("distanceBetween", () => {
    it("returns Euclidean distance by default (squared = true)", () => {
      expect(MathUtils.distanceBetween({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
      expect(MathUtils.distanceBetween({ x: -3, y: -4 }, { x: 0, y: 0 })).toBe(
        5,
      );
      expect(MathUtils.distanceBetween({ x: 2, y: 2 }, { x: 2, y: 2 })).toBe(0);
    });

    it("returns squared distance when squared = false", () => {
      expect(
        MathUtils.distanceBetween({ x: 0, y: 0 }, { x: 3, y: 4 }, false),
      ).toBe(25);
    });
  });

  describe("getRectangleCenter", () => {
    it("returns the center point of a rectangle", () => {
      expect(
        MathUtils.getRectangleCenter({ x: 10, y: 20, width: 30, height: 40 }),
      ).toEqual({
        x: 25,
        y: 40,
      });
      expect(
        MathUtils.getRectangleCenter({ x: -10, y: -10, width: 20, height: 20 }),
      ).toEqual({
        x: 0,
        y: 0,
      });
      expect(
        MathUtils.getRectangleCenter({ x: 5, y: 5, width: 0, height: 0 }),
      ).toEqual({
        x: 5,
        y: 5,
      });
    });
  });

  describe("distanceBetweenPointAndRectangle", () => {
    const rect = { x: 10, y: 10, width: 20, height: 20 };

    it("returns 0 when point is inside or on the edge", () => {
      expect(
        MathUtils.distanceBetweenPointAndRectangle({ x: 15, y: 15 }, rect),
      ).toBe(0);
      expect(
        MathUtils.distanceBetweenPointAndRectangle({ x: 10, y: 10 }, rect),
      ).toBe(0);
      expect(
        MathUtils.distanceBetweenPointAndRectangle({ x: 30, y: 20 }, rect),
      ).toBe(0);
    });

    it("returns perpendicular distance when aligned with an edge", () => {
      expect(
        MathUtils.distanceBetweenPointAndRectangle({ x: 5, y: 20 }, rect),
      ).toBe(5);
      expect(
        MathUtils.distanceBetweenPointAndRectangle({ x: 20, y: 35 }, rect),
      ).toBe(5);
    });

    it("returns Euclidean distance to the nearest corner when diagonal", () => {
      expect(
        MathUtils.distanceBetweenPointAndRectangle({ x: 7, y: 6 }, rect),
      ).toBe(5);
    });
  });

  describe("randomFrom", () => {
    it("returns inclusive integer bounds based on Math.random", () => {
      vi.spyOn(Math, "random")
        .mockReturnValueOnce(0)
        .mockReturnValueOnce(0.9999);
      expect(MathUtils.randomFrom(5, 10)).toBe(5);
      expect(MathUtils.randomFrom(5, 10)).toBe(10);
    });

    it("returns min when min equals max", () => {
      expect(MathUtils.randomFrom(7, 7)).toBe(7);
    });
  });

  describe("randomFromArray", () => {
    it("selects elements based on Math.random", () => {
      const items = ["a", "b", "c"];
      vi.spyOn(Math, "random")
        .mockReturnValueOnce(0)
        .mockReturnValueOnce(0.9999);
      expect(MathUtils.randomFromArray(items)).toBe("a");
      expect(MathUtils.randomFromArray(items)).toBe("c");
    });
  });

  describe("randomPositionFromRect", () => {
    it("returns positions within rectangle bounds respecting margin", () => {
      const rect = { x: 10, y: 20, width: 100, height: 50 };
      vi.spyOn(Math, "random")
        .mockReturnValueOnce(0)
        .mockReturnValueOnce(0)
        .mockReturnValueOnce(0.9999)
        .mockReturnValueOnce(0.9999);

      expect(MathUtils.randomPositionFromRect(rect, 5)).toEqual({
        x: 15,
        y: 25,
      });
      expect(MathUtils.randomPositionFromRect(rect, 5)).toEqual({
        x: 105,
        y: 65,
      });
    });
  });
});
