import { EditMapCommandMessage } from "@workadventure/messages";
import { writable } from "svelte/store";
import { z } from "zod";

const categories = z.enum(["permission", "transient", "validation", "conflict", "unknown"]);
type Category = z.infer<typeof categories>;
const rules: [Category, RegExp][] = [
    ["permission", /not allowed|no editor access|not a valid claim|unauthori[sz]ed|forbidden|permission denied/i],
    ["transient", /time[ -]?out|timed out|deadline|unavailable|disconnect|network|connection (closed|lost|dropped)/i],
    ["conflict", /not found|does not exist|already exists|conflict|missing/i],
    ["validation", /invalid|validation|too large|file size/i],
];
export function classifyRefusal(reason: string): Category {
    return rules.find(([, pattern]) => pattern.test(reason))?.[0] ?? "unknown";
}

const limit = 2_000_000;
const snapshot = z.object({
    reason: z.string(),
    category: categories,
    manualOnly: z.array(z.string()).max(1000),
    commands: z
        .array(z.array(z.number().int().min(0).max(255)))
        .min(1)
        .max(1000),
});

export interface RecoveryAlert {
    reason: string;
    category: Category;
    storageError?: string;
    retrying: boolean;
    autoRetry: boolean;
    retry: () => void;
    discard: () => void;
    dismiss: () => void;
    exportDraft: () => Blob;
}
export const recoveryAlert = writable<RecoveryAlert | undefined>();

export class MapEditorRecovery {
    private key: string;
    private pending = new Map<string, EditMapCommandMessage>();
    private draft = new Map<string, EditMapCommandMessage>();
    private reason = "";
    private category: Category = "unknown";
    private manualOnly = new Set<string>();
    private storageError?: string;
    // A resumed WebSocket replays these commands with their original transport nonces.
    private transportOwned = new Set<string>();
    private interrupted = false;
    private inFlight?: string;

    constructor(
        map: string,
        private storage: Pick<Storage, "getItem" | "setItem" | "removeItem">,
        private send: (message: EditMapCommandMessage) => void,
    ) {
        this.key = "map-editor-draft:" + map;
        recoveryAlert.set(undefined);
        try {
            const raw = storage.getItem(this.key);
            if (!raw) return;
            if (raw.length > limit) throw new Error("Map editor draft exceeds the storage limit");
            const stored = snapshot.parse(JSON.parse(raw));
            for (const bytes of stored.commands) {
                const command = EditMapCommandMessage.decode(Uint8Array.from(bytes));
                if (
                    !command.id ||
                    !command.editMapMessage?.message ||
                    command.editMapMessage.message.$case === "errorCommandMessage"
                )
                    throw new Error("Invalid map editor draft command");
                this.draft.set(command.id, command);
            }
            this.manualOnly = new Set(stored.manualOnly);
            this.reason = stored.reason;
            this.category = stored.category;
            this.show();
        } catch (error) {
            this.draft.clear();
            this.storageError = String(error);
            this.show();
        }
    }

    interrupt(reason: string) {
        if (!this.interrupted) {
            this.transportOwned = new Set(this.pending.keys());
            if (this.inFlight) this.transportOwned.add(this.inFlight);
        }
        this.interrupted = true;
        if (this.awaitingResponse) this.refuse(reason, "transient");
    }

    resume() {
        this.interrupted = false;
        if (this.draft.size) this.show();
        this.reconnect();
    }

    track(message: EditMapCommandMessage) {
        // Redo can send the same history command again while its first acknowledgement is still pending.
        const request = this.has(message.id) ? { ...message, id: crypto.randomUUID() } : message;
        this.pending.set(request.id, request);
        return request;
    }

    has(id: string) {
        return this.pending.has(id) || this.draft.has(id);
    }

    get awaitingResponse() {
        return this.pending.size > 0 || this.inFlight !== undefined;
    }

    rejected(id: string, reason: string) {
        this.transportOwned.delete(id);
        this.refuse(reason);
    }

    refuse(reason: string, category = classifyRefusal(reason)) {
        for (const [id, message] of this.pending) this.draft.set(id, message);
        if (category !== "transient") {
            for (const id of this.draft.keys()) this.manualOnly.add(id);
        }
        this.pending.clear();
        this.inFlight = undefined;
        this.reason = reason;
        this.category = category;
        this.persist();
    }

    accept(id: string) {
        const resumed = this.transportOwned.delete(id);
        this.pending.delete(id);
        this.manualOnly.delete(id);
        if (!this.draft.delete(id)) return;
        const continueReplay = this.inFlight === id;
        if (continueReplay) this.inFlight = undefined;
        this.persist();
        if (continueReplay) this.retry();
        else if (resumed) this.reconnect();
    }

    reconnect() {
        if (this.category === "transient" && !this.manualOnly.size) this.retry();
    }

    private retry() {
        const next = this.draft.values().next().value;
        if (!next || this.inFlight || this.interrupted || this.transportOwned.size) return;
        this.inFlight = next.id;
        this.show();
        try {
            this.send(next);
        } catch (error) {
            this.refuse(error instanceof Error ? error.message : String(error), "transient");
        }
    }

    private persist() {
        try {
            this.storageError = undefined;
            if (!this.draft.size) {
                this.storage.removeItem(this.key);
                recoveryAlert.set(undefined);
                return;
            }
            const commands = Array.from(this.draft.values(), (command) =>
                Array.from(EditMapCommandMessage.encode(command).finish()),
            );
            const serialized = JSON.stringify({
                reason: this.reason,
                category: this.category,
                manualOnly: [...this.manualOnly],
                commands,
            });
            if (commands.length > 1000 || serialized.length > limit)
                throw new Error("Map editor draft exceeds the storage limit");
            this.storage.setItem(this.key, serialized);
            this.show();
        } catch (error) {
            this.storageError = String(error);
            this.show();
        }
    }

    private show() {
        recoveryAlert.set({
            reason: this.reason,
            category: this.category,
            storageError: this.storageError,
            autoRetry: this.category === "transient" && !this.manualOnly.size,
            retrying: !!this.inFlight || this.interrupted || this.transportOwned.size > 0,
            exportDraft: () =>
                new Blob(
                    [
                        JSON.stringify(
                            Array.from(this.draft.values(), (command) => EditMapCommandMessage.toJSON(command)),
                            null,
                            2,
                        ),
                    ],
                    { type: "application/json" },
                ),
            retry: () => this.retry(),
            dismiss: () => recoveryAlert.set(undefined),
            discard: () => {
                this.manualOnly.clear();
                this.draft.clear();
                this.persist();
            },
        });
    }
}
