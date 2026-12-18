import { expect, it, vi } from "vitest";
import { get } from "svelte/store";
import { classifyRefusal, MapEditorRecovery, recoveryAlert } from "./MapEditorRecovery";

it.each([
    ["User has no editor access", "permission"],
    ["14 UNAVAILABLE: Connection dropped", "transient"],
    ["Area not found", "conflict"],
    ["Invalid property", "validation"],
    ["Hook refused this area", "unknown"],
])("classifies %s", (reason, category) => expect(classifyRefusal(reason)).toBe(category));

function setup() {
    const data = new Map<string, string>();
    const storage = {
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => data.set(key, value),
        removeItem: (key: string) => data.delete(key),
    };
    const send = vi.fn();
    const recovery = new MapEditorRecovery("map", storage, send);
    const command = {
        id: "edit",
        editMapMessage: { message: { $case: "deleteEntityMessage", deleteEntityMessage: { id: "entity" } } },
    } as const;
    return { command, recovery, send, data, storage };
}

it("restores transient commands and clears them only after acknowledgement", () => {
    const { command, recovery, send, data, storage } = setup();
    recovery.track(command);
    recovery.refuse("connection closed", "transient");
    const restored = new MapEditorRecovery("map", storage, send);
    restored.reconnect();
    expect(send).toHaveBeenCalledWith(command);
    expect(data.size).toBe(1);
    restored.accept("edit");
    expect(data.size).toBe(0);
});

it("preserves queue order through retries and acknowledges one command at a time", () => {
    const { command, recovery, send, data } = setup();
    const next = { ...command, id: "second" };
    recovery.track(command);
    recovery.track(next);
    recovery.refuse("Area not found");
    recovery.reconnect();
    expect(send).not.toHaveBeenCalled();
    get(recoveryAlert)?.retry();
    get(recoveryAlert)?.retry();
    expect(send.mock.calls).toEqual([[command]]);
    recovery.accept(command.id);
    expect(send.mock.calls).toEqual([[command], [next]]);
    expect(data.size).toBe(1);
    recovery.accept(next.id);
    expect(data.size).toBe(0);
});

it("keeps permission refusals available after dismissal and another disconnection", () => {
    const { command, recovery, send, storage } = setup();
    recovery.track(command);
    recovery.refuse("User has no editor access");
    get(recoveryAlert)?.dismiss();
    recovery.track({ ...command, id: "later" });
    recovery.refuse("Socket closed", "transient");
    const restored = new MapEditorRecovery("map", storage, send);
    restored.reconnect();
    expect(send).not.toHaveBeenCalled();
});

it("isolates drafts by map and discards only the displayed map", () => {
    const { command, recovery, send, data, storage } = setup();
    recovery.track(command);
    recovery.refuse("Invalid entity");
    new MapEditorRecovery("other", storage, send).reconnect();
    expect(get(recoveryAlert)).toBeUndefined();
    new MapEditorRecovery("map", storage, send).reconnect();
    expect(get(recoveryAlert)?.reason).toBe("Invalid entity");
    get(recoveryAlert)?.discard();
    expect(data.size).toBe(0);
});

it("lets the resumed transport acknowledge buffered edits before sending offline edits", () => {
    const { command, recovery, send, data } = setup();
    recovery.track(command);
    recovery.interrupt("Proxy disconnected");
    const offline = { ...command, id: "offline" };
    recovery.track(offline);
    recovery.refuse("Proxy disconnected", "transient");
    recovery.resume();
    expect(send).not.toHaveBeenCalled();
    recovery.accept(command.id);
    expect(send.mock.calls).toEqual([[offline]]);
    recovery.accept(offline.id);
    expect(data.size).toBe(0);
});

it("correlates repeated executions of the same history command separately", () => {
    const { command, recovery, send } = setup();
    const first = recovery.track(command);
    const repeated = recovery.track(command);
    expect(repeated.id).not.toBe(first.id);
    recovery.accept(first.id);
    recovery.refuse("conflict");
    get(recoveryAlert)?.retry();
    expect(send.mock.calls).toEqual([[repeated]]);
});
