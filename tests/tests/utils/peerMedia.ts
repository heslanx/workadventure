import { expect, type Page } from "@playwright/test";

declare global {
    interface Window {
        __peerConnections: RTCPeerConnection[];
        __localDescriptionCount: number;
    }
}

// Keeps every peer connection and counts the local descriptions, so the test can see each renegotiation
export async function observePeerConnections(page: Page): Promise<void> {
    await page.addInitScript(() => {
        window.__peerConnections = [];
        window.__localDescriptionCount = 0;
        const NativePeerConnection = window.RTCPeerConnection;
        window.RTCPeerConnection = class extends NativePeerConnection {
            constructor(configuration?: RTCConfiguration) {
                super(configuration);
                window.__peerConnections.push(this);
            }
            setLocalDescription(description?: RTCLocalSessionDescriptionInit): Promise<void> {
                window.__localDescriptionCount++;
                return super.setLocalDescription(description);
            }
        };
    });
}

export function receivedMediaBytes(page: Page): Promise<{ audio: number; video: number }> {
    return page.evaluate(async () => {
        const bytes = { audio: 0, video: 0 };
        for (const pc of window.__peerConnections) {
            if (pc.connectionState === "closed") continue;
            (await pc.getStats()).forEach((report: { type: string; kind?: string; bytesReceived?: number }) => {
                if (report.type === "inbound-rtp" && (report.kind === "audio" || report.kind === "video")) {
                    bytes[report.kind] += report.bytesReceived ?? 0;
                }
            });
        }
        return bytes;
    });
}

export async function expectInboundMediaToFlow(page: Page): Promise<void> {
    const start = await receivedMediaBytes(page);
    await expect
        .poll(
            async () => {
                const now = await receivedMediaBytes(page);
                return { audio: now.audio > start.audio, video: now.video > start.video };
            },
            { timeout: 15_000 },
        )
        .toEqual({ audio: true, video: true });
}
