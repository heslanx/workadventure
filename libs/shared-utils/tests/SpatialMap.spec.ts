import { Subject } from "rxjs";
import { describe, expect, it, vi } from "vitest";
import type { PositionInterface } from "../src/Movable";
import { SpatialMap } from "../src/SpatialMap";

class TestMovable {
    private readonly movedSubject = new Subject<PositionInterface>();
    public readonly moved$ = this.movedSubject.asObservable();

    public constructor(
        private x: number,
        private y: number,
    ) {}

    public getPosition(): PositionInterface {
        return { x: this.x, y: this.y };
    }

    public moveTo(x: number, y: number): void {
        this.x = x;
        this.y = y;
        this.movedSubject.next({ x, y });
    }
}

describe("SpatialMap", () => {
    it("should update query results when a value moves", () => {
        const spatialMap = new SpatialMap<string, TestMovable>(10);
        const movable = new TestMovable(0, 0);

        spatialMap.set("movable", movable);

        expect(spatialMap.queryCircle(0, 0, 5)).toEqual([movable]);

        movable.moveTo(100, 100);

        expect(spatialMap.queryCircle(0, 0, 5)).toEqual([]);
        expect(spatialMap.queryCircle(100, 100, 5)).toEqual([movable]);
    });

    it("should stop tracking a value after delete", () => {
        const spatialMap = new SpatialMap<string, TestMovable>(10);
        const movable = new TestMovable(0, 0);

        spatialMap.set("movable", movable);
        spatialMap.delete("movable");
        movable.moveTo(100, 100);

        expect(spatialMap.queryCircle(100, 100, 5)).toEqual([]);
    });

    it("handles negative coordinates, cell boundaries, and large coordinates without key collisions", () => {
        const spatialMap = new SpatialMap<string, TestMovable>(64);
        const negBoth = new TestMovable(-10, -20);
        const negXPosY = new TestMovable(-10, 20);
        const posXNegY = new TestMovable(10, -20);
        const mirrored = new TestMovable(-20, -10);
        const extremeNeg = new TestMovable(-1e12, -1e12);
        const extremePos = new TestMovable(1e12, 1e12);

        spatialMap.set("negBoth", negBoth);
        spatialMap.set("negXPosY", negXPosY);
        spatialMap.set("posXNegY", posXNegY);
        spatialMap.set("mirrored", mirrored);
        spatialMap.set("extremeNeg", extremeNeg);
        spatialMap.set("extremePos", extremePos);

        expect(new Set(spatialMap.queryCircle(-15, -15, 20))).toEqual(new Set([negBoth, mirrored]));
        expect(spatialMap.queryCircle(-10, 20, 5)).toEqual([negXPosY]);
        expect(spatialMap.queryCircle(10, -20, 5)).toEqual([posXNegY]);
        expect(spatialMap.queryCircle(-1e12, -1e12, 10)).toEqual([extremeNeg]);
        expect(spatialMap.queryCircle(1e12, 1e12, 10)).toEqual([extremePos]);

        // Cross cell boundary from (-1, -1) into (0, 0)
        negBoth.moveTo(0, 0);
        expect(spatialMap.queryCircle(-10, -20, 5)).toEqual([]);
        expect(spatialMap.queryCircle(0, 0, 5)).toEqual([negBoth]);
    });

    it("does not touch cell Map when moving within the same cell and updates entry position accurately", () => {
        const spatialMap = new SpatialMap<string, TestMovable>(64);
        const movable = new TestMovable(10, 10);
        spatialMap.set("movable", movable);

        const cells = (spatialMap as unknown as { cells: Map<unknown, unknown> }).cells;
        const getSpy = vi.spyOn(cells, "get");
        const setSpy = vi.spyOn(cells, "set");
        const deleteSpy = vi.spyOn(cells, "delete");

        // Moves inside [0, 64) x [0, 64) stay in cell (0, 0)
        movable.moveTo(20, 25);
        movable.moveTo(63.9, 63.9);

        expect(getSpy).not.toHaveBeenCalled();
        expect(setSpy).not.toHaveBeenCalled();
        expect(deleteSpy).not.toHaveBeenCalled();

        // Exact squared distance still uses the updated (63.9, 63.9) coordinates
        expect(spatialMap.queryCircle(64, 64, 1)).toEqual([movable]);
        expect(spatialMap.queryCircle(10, 10, 5)).toEqual([]);

        // Crossing into cell (1, 0) updates cells
        movable.moveTo(64, 10);
        expect(deleteSpy).toHaveBeenCalledTimes(1);
        expect(setSpy).toHaveBeenCalledTimes(1);
        expect(spatialMap.queryCircle(64, 10, 1)).toEqual([movable]);
    });

    it("reuses output array in queryCircleInto", () => {
        const spatialMap = new SpatialMap<string, TestMovable>(64);
        const a = new TestMovable(10, 10);
        const b = new TestMovable(200, 200);
        spatialMap.set("a", a);
        spatialMap.set("b", b);

        const out: TestMovable[] = [b];
        const returned = spatialMap.queryCircleInto(10, 10, 20, out);

        expect(returned).toBe(out);
        expect(out).toEqual([a]);
    });
});
