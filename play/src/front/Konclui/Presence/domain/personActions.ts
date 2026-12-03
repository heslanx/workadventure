/**
 * What a person's row opens: the actions that can be taken on a person, most likely first, in the same order for everyone.
 * The order is the whole contract, so a member learns it once: go to the person, write to them, copy the name.
 */
export type PersonActionId = "go" | "message" | "copyName";

/** Why an action cannot act now. An action with a reason stays in its place, focusable, and says why. */
export type PersonActionReason = "elsewhere" | "noAccount";

export interface PersonAction {
    readonly id: PersonActionId;
    /** `undefined` when the action can act. */
    readonly reason: PersonActionReason | undefined;
}

export interface PersonActionsInput {
    /** In another room of the world: the player cannot walk there from this map. */
    readonly elsewhere: boolean;
    /** The chat account of the person, which the direct conversation is opened by. */
    readonly chatId: string | undefined;
    /** The room has a chat to write in. A room without one offers no message at all, as there is nothing to be refused. */
    readonly chatEnabled: boolean;
}

export function hasChatAccount(chatId: string | undefined): chatId is string {
    return chatId !== undefined && chatId !== "";
}

/** The actions of one person: two to three, never reordered, and every one of them either acts or says why it cannot. */
export function personActions(input: PersonActionsInput): readonly PersonAction[] {
    const actions: PersonAction[] = [{ id: "go", reason: input.elsewhere ? "elsewhere" : undefined }];
    if (input.chatEnabled) {
        actions.push({ id: "message", reason: hasChatAccount(input.chatId) ? undefined : "noAccount" });
    }
    actions.push({ id: "copyName", reason: undefined });
    return actions;
}

/** The index of the action the focus lands on when the menu opens: the first that can act, or the first when none can. */
export function firstActionIndex(actions: readonly PersonAction[]): number {
    const index = actions.findIndex((action) => action.reason === undefined);
    return index < 0 ? 0 : index;
}
