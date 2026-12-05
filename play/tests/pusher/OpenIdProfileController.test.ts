import { describe, expect, it, vi } from "vitest";
import type { Application } from "express";

vi.mock("../../src/pusher/enums/EnvironmentVariable", () => import("./mocks/pusherEnvironmentVariableMock"));
vi.mock("../../src/pusher/services/OpenIDClient", () => ({
    openIDClient: { checkTokenAuth: vi.fn() },
}));

import { OpenIdProfileController } from "../../src/pusher/controllers/OpenIdProfileController";

function createController(): OpenIdProfileController {
    const app = {
        get: vi.fn(),
    } as unknown as Application;
    return new OpenIdProfileController(app);
}

describe("OpenIdProfileController.buildHtml", () => {
    it("escapes HTML special characters in domain, email, name, and tags", () => {
        const controller = createController();
        const html = controller.buildHtml(
            'https://idp.example/<script>alert("d")</script>',
            'user@example.com<img src=x onerror="alert(1)">',
            'Alice <b>"Boss"</b>',
            "https://cdn.example.com/avatar.png",
            ["admin<script>x</script>", "role&team"],
        );

        expect(html).not.toContain("<script>");
        expect(html).not.toContain('onerror="alert(1)"');
        expect(html).not.toContain("<b>");
        expect(html).toContain("&lt;script&gt;alert(&quot;d&quot;)&lt;/script&gt;");
        expect(html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
        expect(html).toContain("Alice &lt;b&gt;&quot;Boss&quot;&lt;/b&gt;");
        expect(html).toContain("admin&lt;script&gt;x&lt;/script&gt;, role&amp;team");
    });

    it("falls back to the default logo for unsafe picture URLs", () => {
        const controller = createController();

        const jsUrlHtml = controller.buildHtml(
            "https://idp.example",
            "user@example.com",
            "Alice",
            "javascript:alert(1)",
        );
        expect(jsUrlHtml).toContain('src="/static/images/konclui/icon-192x192.png"');
        expect(jsUrlHtml).not.toContain("javascript:alert(1)");

        const attrBreakoutHtml = controller.buildHtml(
            "https://idp.example",
            "user@example.com",
            "Alice",
            'https://cdn.example.com/a.png" onerror="alert(1)',
        );
        expect(attrBreakoutHtml).not.toContain('" onerror="');
    });
});
