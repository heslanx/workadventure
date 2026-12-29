import { describe, expect, it, vi } from "vitest";

const copyMock = vi.fn<() => Promise<void>>().mockResolvedValue();
vi.mock("../fileSystem", () => ({
    fileSystem: {
        copy: copyMock,
    },
}));

vi.mock("../Services/PathMapper", () => ({
    mapPathUsingDomainWithPrefix: (hostname: string, filePath: string) => `${hostname}/${filePath}`,
}));

const { CustomFileService } = await import("../Services/CustomFileService");

describe("CustomFileService.copySharedFile", () => {
    it("returns undefined instead of throwing when link is malformed or relative", async () => {
        const service = new CustomFileService("maps.test");
        const result = await service.copySharedFile({
            id: "prop-2",
            type: "openFile",
            name: "doc.pdf",
            link: "/relative/path/doc-prop-1.pdf",
            newTab: false,
            hideUrl: false,
        });

        expect(result).toBeUndefined();
        expect(copyMock).not.toHaveBeenCalled();
    });

    it("copies a shared file and returns the updated absolute URL", async () => {
        copyMock.mockClear();
        const service = new CustomFileService("maps.test");
        const result = await service.copySharedFile({
            id: "prop-2",
            type: "openFile",
            name: "doc.pdf",
            link: "https://maps.test/files/doc-prop-1.pdf",
            newTab: false,
            hideUrl: false,
        });

        expect(copyMock).toHaveBeenCalledOnce();
        expect(result).toBe("https://maps.test/files/doc-prop-2.pdf");
    });
});
