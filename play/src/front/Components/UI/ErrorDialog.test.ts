// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import { get } from "svelte/store";
import { loadLocale } from "../../../i18n/i18n-util.sync";
import { setLocale } from "../../../i18n/i18n-svelte";
import { errorStore } from "../../Stores/ErrorStore";
import ErrorDialog from "./ErrorDialog.svelte";

const { config } = vi.hoisted(() => ({
    config: { roomReportUrl: undefined as string | undefined, envReportUrl: undefined as string | undefined },
}));
vi.mock("../../Connection/ConnectionManager", () => ({
    connectionManager: {
        get currentRoom() {
            return config.roomReportUrl === undefined ? undefined : { reportIssuesUrl: config.roomReportUrl };
        },
    },
}));
vi.mock("../../Enum/EnvironmentVariable", () => ({
    get REPORT_ISSUES_URL() {
        return config.envReportUrl;
    },
}));

const RAW = "TypeError: Cannot read properties of undefined (reading 'id')";

describe("ErrorDialog", () => {
    const target = document.createElement("div");
    const reload = vi.fn();
    let component: ReturnType<typeof mount> | undefined;

    const byId = (id: string) => target.querySelector<HTMLElement>(`[data-testid="${id}"]`);
    const open = () => {
        component = mount(ErrorDialog, { target });
        flushSync();
    };

    beforeEach(() => {
        loadLocale("en-US");
        setLocale("en-US");
        vi.stubGlobal("location", { reload, href: "https://play.example.com/_/global/map.wam" });
        vi.spyOn(console, "warn").mockImplementation(() => {});
        config.roomReportUrl = undefined;
        config.envReportUrl = undefined;
        document.body.appendChild(target);
    });

    afterEach(async () => {
        const mounted = component;
        component = undefined;
        if (mounted) await unmount(mounted);
        target.remove();
        errorStore.clearClosableMessages();
        errorStore.clearMessageById("fatal");
        errorStore.clearMessageById("fatal-2");
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        vi.clearAllMocks();
    });

    describe("a message that cannot be closed", () => {
        beforeEach(() => {
            errorStore.addErrorMessage(RAW, { closable: false, id: "fatal" });
        });

        it("still has a button: the reload, as the one accent button", () => {
            open();

            const buttons = Array.from(target.querySelectorAll("button")).filter(
                (candidate) => !candidate.closest("details"),
            );
            expect(buttons).toHaveLength(1);
            expect(buttons[0]).toBe(byId("error-dialog-reload"));
            expect(buttons[0]?.textContent?.trim()).toBe("Reload");
            expect(buttons[0]?.className).toContain("bg-(--k-accent)");
            expect(byId("error-dialog-close")).toBeNull();

            buttons[0]?.click();
            expect(reload).toHaveBeenCalledTimes(1);
        });

        it("says in a sentence that the page cannot go on and what to do", () => {
            open();

            expect(target.textContent).toContain("Something went wrong and this page cannot go on.");
            expect(target.textContent).toContain("Reload the page to continue.");
        });

        it("puts the focus on the dialog, not on a button that a stray key would press", () => {
            open();

            expect(document.activeElement).toBe(byId("error-dialog"));
        });
    });

    describe("a message that can be closed", () => {
        beforeEach(() => {
            errorStore.addErrorMessage(RAW);
        });

        it("offers Close as the main action and Reload beside it, and Close removes the message", () => {
            open();

            expect(byId("error-dialog-close")?.className).toContain("bg-(--k-accent)");
            expect(byId("error-dialog-reload")?.className).not.toContain("bg-(--k-accent)");

            byId("error-dialog-close")?.click();

            expect(get(errorStore)).toHaveLength(0);
            expect(reload).not.toHaveBeenCalled();
        });

        it("starts on Close", () => {
            open();

            expect(document.activeElement).toBe(byId("error-dialog-close"));
        });

        it("says what happened and what to do before it shows the message as thrown", () => {
            open();

            expect(target.textContent).toContain("Something went wrong and what you asked did not finish.");
            expect(target.textContent).toContain("Close this notice and try again.");
        });
    });

    describe("the raw message", () => {
        it("is under a collapsed 'Show details', not in the sentence", () => {
            errorStore.addErrorMessage(RAW);
            open();

            const details = byId("error-details") as HTMLDetailsElement;
            expect(details.open).toBe(false);
            expect(details.querySelector("summary")?.textContent?.trim()).toBe("Show details");
            expect(details.querySelector("pre")?.textContent).toBe(RAW);
            expect(target.querySelector("p")?.textContent).not.toContain("TypeError");
        });

        it("holds every message, and two messages without an id do not break the dialog", () => {
            errorStore.addErrorMessage("first failure");
            errorStore.addErrorMessage("second failure");

            expect(() => open()).not.toThrow();

            expect(byId("error-details")?.querySelector("pre")?.textContent).toBe("first failure\n\nsecond failure");
        });

        it("has no details block when there is nothing to show", () => {
            errorStore.addErrorMessage(" ", { closable: false, id: "fatal" });
            open();

            expect(byId("error-details")).toBeNull();
            expect(byId("error-dialog-reload")).not.toBeNull();
        });
    });

    describe("help", () => {
        beforeEach(() => {
            errorStore.addErrorMessage(RAW);
        });

        it("no longer sends anyone to the upstream project's FAQ", () => {
            open();

            expect(target.querySelector('a[href*="workadventu.re"]')).toBeNull();
            expect(target.textContent).not.toContain("FAQ");
            expect(target.querySelector("a")).toBeNull();
        });

        it("with no report page configured, says to ask the administrator and links nowhere", () => {
            open();

            expect(target.textContent).toContain("you may contact the administrator of the world.");
            expect(byId("error-dialog-report")).toBeNull();
        });

        it("links to the world's report page when it has one", () => {
            config.roomReportUrl = "https://support.example.com/report";
            open();

            const link = byId("error-dialog-report") as HTMLAnchorElement;
            expect(link.href).toBe("https://support.example.com/report");
            expect(link.target).toBe("_blank");
            expect(link.rel).toContain("noopener");
        });

        it("falls back to the report page of the deployment", () => {
            config.envReportUrl = "https://help.example.com/";
            open();

            expect((byId("error-dialog-report") as HTMLAnchorElement).href).toBe("https://help.example.com/");
        });

        it("prefers the world's page over the deployment's", () => {
            config.roomReportUrl = "https://support.example.com/report";
            config.envReportUrl = "https://help.example.com/";
            open();

            expect((byId("error-dialog-report") as HTMLAnchorElement).href).toBe("https://support.example.com/report");
        });

        it("does not link a page that is not http(s)", () => {
            config.roomReportUrl = "javascript:alert(1)";
            open();

            expect(byId("error-dialog-report")).toBeNull();
            expect(target.textContent).toContain("contact the administrator of the world");
        });
    });

    it("is an alert dialog named by its title and described by its sentence", () => {
        errorStore.addErrorMessage(RAW);
        open();

        const dialog = byId("error-dialog");
        expect(dialog?.getAttribute("role")).toBe("alertdialog");
        const name = document.getElementById(dialog?.getAttribute("aria-labelledby") ?? "");
        const description = document.getElementById(dialog?.getAttribute("aria-describedby") ?? "");
        expect(name?.tagName).toBe("H2");
        expect(description?.textContent).toContain("Something went wrong");
    });
});
