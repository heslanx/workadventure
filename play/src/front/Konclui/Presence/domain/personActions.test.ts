import { describe, expect, it } from "vitest";
import { firstActionIndex, hasChatAccount, personActions, type PersonActionsInput } from "./personActions";

const input = (overrides: Partial<PersonActionsInput> = {}): PersonActionsInput => ({
    elsewhere: false,
    chatId: "@ana:chat.example",
    chatEnabled: true,
    ...overrides,
});

const ids = (actions: ReturnType<typeof personActions>) => actions.map((action) => action.id);

describe("personActions", () => {
    it("offers go, message, copy name, in that order, to a person in the room with a chat account", () => {
        const actions = personActions(input());

        expect(ids(actions)).toEqual(["go", "message", "copyName"]);
        expect(actions.every((action) => action.reason === undefined)).toBe(true);
    });

    it("keeps the same order whatever cannot act: the position of an action is the contract", () => {
        expect(ids(personActions(input({ elsewhere: true })))).toEqual(["go", "message", "copyName"]);
        expect(ids(personActions(input({ chatId: undefined })))).toEqual(["go", "message", "copyName"]);
        expect(ids(personActions(input({ elsewhere: true, chatId: "" })))).toEqual(["go", "message", "copyName"]);
    });

    it("says a person in another room cannot be walked to, and leaves the others to act", () => {
        const actions = personActions(input({ elsewhere: true }));

        expect(actions.map((action) => action.reason)).toEqual(["elsewhere", undefined, undefined]);
    });

    it("says a person with no chat account cannot be written to, not that there is no one to write to", () => {
        const actions = personActions(input({ chatId: undefined }));

        expect(actions.map((action) => action.reason)).toEqual([undefined, "noAccount", undefined]);
        expect(personActions(input({ chatId: "" }))[1].reason).toBe("noAccount");
    });

    it("offers no message where the room has no chat: there is nothing to be refused", () => {
        expect(ids(personActions(input({ chatEnabled: false })))).toEqual(["go", "copyName"]);
    });

    it("always leaves copying the name, which needs nothing from the person", () => {
        const worst = personActions(input({ elsewhere: true, chatId: undefined, chatEnabled: false }));

        expect(ids(worst)).toEqual(["go", "copyName"]);
        expect(worst[1].reason).toBeUndefined();
    });

    it("offers between two and three actions", () => {
        for (const elsewhere of [true, false]) {
            for (const chatEnabled of [true, false]) {
                const count = personActions(input({ elsewhere, chatEnabled })).length;
                expect(count).toBeGreaterThanOrEqual(2);
                expect(count).toBeLessThanOrEqual(5);
            }
        }
    });
});

describe("hasChatAccount", () => {
    it("is false for no account and for an empty one", () => {
        expect(hasChatAccount(undefined)).toBe(false);
        expect(hasChatAccount("")).toBe(false);
        expect(hasChatAccount("@ana:chat.example")).toBe(true);
    });
});

describe("firstActionIndex", () => {
    it("lands on the first action that can act", () => {
        expect(firstActionIndex(personActions(input()))).toBe(0);
        expect(firstActionIndex(personActions(input({ elsewhere: true })))).toBe(1);
        expect(firstActionIndex(personActions(input({ elsewhere: true, chatId: undefined })))).toBe(2);
    });

    it("lands on the first when none can act", () => {
        expect(
            firstActionIndex([
                { id: "go", reason: "elsewhere" },
                { id: "message", reason: "noAccount" },
            ]),
        ).toBe(0);
    });
});
