import { describe, expect, it } from "vitest";
import { resolveFileType } from "./fileType";

describe("resolveFileType", () => {
    it("maps known extensions case-insensitively with folded category styles", () => {
        expect(resolveFileType("Quarter-Report.PDF")).toMatchObject({ label: "PDF", category: "pdf" });
        expect(resolveFileType("budget.xlsx")).toMatchObject({ label: "XLSX", category: "sheet" });
        expect(resolveFileType("archive.zip?download=1")).toMatchObject({ label: "ZIP", category: "archive" });
        expect(resolveFileType("index.ts")).toMatchObject({ label: "TS", category: "code" });
    });

    it("falls back to uppercase unknown extensions, MIME type, and FILE", () => {
        expect(resolveFileType("diagram.drawio")).toMatchObject({ label: "DRAW", category: "generic" });
        expect(resolveFileType("attachment", "application/pdf")).toMatchObject({ label: "PDF", category: "pdf" });
        expect(resolveFileType("recording", "audio/webm;codecs=opus")).toMatchObject({
            label: "AUD",
            category: "audio",
        });
        expect(resolveFileType("README")).toMatchObject({ label: "FILE", category: "generic" });
    });
});
