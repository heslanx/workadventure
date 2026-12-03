export type FileCategory =
    "pdf" | "doc" | "sheet" | "slide" | "code" | "archive" | "image" | "audio" | "video" | "text" | "generic";

export interface FileTypeInfo {
    readonly label: string;
    readonly category: FileCategory;
    readonly badgeBg: string;
    readonly badgeFg: string;
}

const CATEGORY_STYLES: Readonly<Record<FileCategory, Pick<FileTypeInfo, "badgeBg" | "badgeFg">>> = {
    pdf: { badgeBg: "#b91c1c", badgeFg: "#ffffff" },
    doc: { badgeBg: "#1d4ed8", badgeFg: "#ffffff" },
    sheet: { badgeBg: "#047857", badgeFg: "#ffffff" },
    slide: { badgeBg: "#b45309", badgeFg: "#ffffff" },
    code: { badgeBg: "#6d28d9", badgeFg: "#ffffff" },
    archive: { badgeBg: "#7c2d12", badgeFg: "#ffffff" },
    image: { badgeBg: "#0f766e", badgeFg: "#ffffff" },
    audio: { badgeBg: "#9d174d", badgeFg: "#ffffff" },
    video: { badgeBg: "#4338ca", badgeFg: "#ffffff" },
    text: { badgeBg: "#334155", badgeFg: "#ffffff" },
    generic: { badgeBg: "#1f3349", badgeFg: "#f0f5fb" },
};

const EXT_MAP: Readonly<Record<string, { label: string; category: FileCategory }>> = {
    pdf: { label: "PDF", category: "pdf" },
    doc: { label: "DOC", category: "doc" },
    docx: { label: "DOCX", category: "doc" },
    odt: { label: "ODT", category: "doc" },
    rtf: { label: "RTF", category: "doc" },
    xls: { label: "XLS", category: "sheet" },
    xlsx: { label: "XLSX", category: "sheet" },
    csv: { label: "CSV", category: "sheet" },
    ods: { label: "ODS", category: "sheet" },
    ppt: { label: "PPT", category: "slide" },
    pptx: { label: "PPTX", category: "slide" },
    key: { label: "KEY", category: "slide" },
    zip: { label: "ZIP", category: "archive" },
    tar: { label: "TAR", category: "archive" },
    gz: { label: "GZ", category: "archive" },
    tgz: { label: "TGZ", category: "archive" },
    rar: { label: "RAR", category: "archive" },
    "7z": { label: "7Z", category: "archive" },
    ts: { label: "TS", category: "code" },
    tsx: { label: "TSX", category: "code" },
    js: { label: "JS", category: "code" },
    jsx: { label: "JSX", category: "code" },
    json: { label: "JSON", category: "code" },
    html: { label: "HTML", category: "code" },
    css: { label: "CSS", category: "code" },
    py: { label: "PY", category: "code" },
    sh: { label: "SH", category: "code" },
    yml: { label: "YML", category: "code" },
    yaml: { label: "YAML", category: "code" },
    md: { label: "MD", category: "code" },
    png: { label: "PNG", category: "image" },
    jpg: { label: "JPG", category: "image" },
    jpeg: { label: "JPEG", category: "image" },
    webp: { label: "WEBP", category: "image" },
    gif: { label: "GIF", category: "image" },
    svg: { label: "SVG", category: "image" },
    mp3: { label: "MP3", category: "audio" },
    wav: { label: "WAV", category: "audio" },
    ogg: { label: "OGG", category: "audio" },
    m4a: { label: "M4A", category: "audio" },
    mp4: { label: "MP4", category: "video" },
    webm: { label: "WEBM", category: "video" },
    mov: { label: "MOV", category: "video" },
    txt: { label: "TXT", category: "text" },
    log: { label: "LOG", category: "text" },
};

function categoryFromMime(mimeType: string): { label: string; category: FileCategory } | undefined {
    const normalized = mimeType.toLowerCase().split(";")[0]?.trim() ?? "";
    if (normalized === "") return undefined;
    if (normalized === "application/pdf") return { label: "PDF", category: "pdf" };
    if (normalized.includes("spreadsheet") || normalized === "text/csv") return { label: "CSV", category: "sheet" };
    if (normalized.includes("presentation")) return { label: "PPT", category: "slide" };
    if (normalized.includes("wordprocessing") || normalized === "application/msword") {
        return { label: "DOC", category: "doc" };
    }
    if (normalized.includes("zip") || normalized.includes("compressed") || normalized.includes("archive")) {
        return { label: "ZIP", category: "archive" };
    }
    if (normalized === "application/json" || normalized.includes("javascript") || normalized.includes("typescript")) {
        return { label: "CODE", category: "code" };
    }
    if (normalized.startsWith("image/")) return { label: "IMG", category: "image" };
    if (normalized.startsWith("audio/")) return { label: "AUD", category: "audio" };
    if (normalized.startsWith("video/")) return { label: "VID", category: "video" };
    if (normalized.startsWith("text/")) return { label: "TXT", category: "text" };
    return undefined;
}

/** Resolves a short display badge and semantic color from a filename extension or MIME type. */
export function resolveFileType(fileName?: string, mimeType?: string): FileTypeInfo {
    const cleanName = (fileName ?? "").trim().split(/[?#]/)[0] ?? "";
    const dotIndex = cleanName.lastIndexOf(".");
    if (dotIndex > 0 && dotIndex < cleanName.length - 1) {
        const ext = cleanName.slice(dotIndex + 1).toLowerCase();
        const mapped = EXT_MAP[ext];
        if (mapped !== undefined) {
            return { ...mapped, ...CATEGORY_STYLES[mapped.category] };
        }
        const shortExt = ext
            .replace(/[^a-z0-9]/gi, "")
            .slice(0, 4)
            .toUpperCase();
        if (shortExt !== "") {
            return { label: shortExt, category: "generic", ...CATEGORY_STYLES.generic };
        }
    }

    if (mimeType) {
        const fromMime = categoryFromMime(mimeType);
        if (fromMime !== undefined) {
            return { ...fromMime, ...CATEGORY_STYLES[fromMime.category] };
        }
    }

    return { label: "FILE", category: "generic", ...CATEGORY_STYLES.generic };
}
