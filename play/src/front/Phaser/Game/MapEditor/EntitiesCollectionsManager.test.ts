import { afterEach, describe, expect, it, vi } from "vitest";
import { EntitiesCollectionsManager } from "./EntitiesCollectionsManager";

describe("EntitiesCollectionsManager", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("ignores 404 entity collection responses without logging an error", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 404, statusText: "Not Found" })));
        const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

        const manager = new EntitiesCollectionsManager();
        manager.loadCollections([
            { url: "https://example.test/map-storage/assets/entities/entities.json", type: "Custom" },
        ]);

        const prefab = await manager.getEntityPrefab("All Object Collection", "missing");
        expect(prefab).toBeUndefined();
        expect(errorSpy).not.toHaveBeenCalled();
    });

    it("logs non-404 failed responses when loading an entity collection", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn().mockResolvedValue(new Response(null, { status: 500, statusText: "Internal Server Error" })),
        );
        const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

        const manager = new EntitiesCollectionsManager();
        manager.loadCollections([
            { url: "https://example.test/map-storage/assets/entities/entities.json", type: "Custom" },
        ]);

        await manager.getEntityPrefab("All Object Collection", "missing");
        expect(errorSpy).toHaveBeenCalledWith(
            "Error while loading entity collection",
            "https://example.test/map-storage/assets/entities/entities.json",
            expect.any(Error),
        );
    });
});
