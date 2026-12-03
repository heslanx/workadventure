import type { BaseTranslation } from "../i18n-types";

const report: BaseTranslation = {
    block: {
        blockedNotice: "{userName} is blocked. You no longer see or hear each other.",
        unblockedNotice: "{userName} is unblocked.",
        undoBlock: "Unblock",
        undoUnblock: "Block again",
        title: "Block",
        content: "Block any communication from and to {userName}. This can be reverted.",
        unblock: "Unblock this user",
        block: "Block this user",
    },
    title: "Report",
    content: "Send a report message to the administrators of this room. They may later ban this user.",
    message: {
        title: "Your message: ",
        empty: "Report message cannot to be empty.",
        error: "Report message error, you can contact the administrator.",
    },
    submit: "Report this user",
    moderate: {
        sendFailed: "Not sent: the connection to the server is down. Your text is kept; try again in a moment.",
        title: "Moderate {userName}",
        action: "Moderate",
        block: "Block",
        report: "Report",
        noSelect: "ERROR : There is no action selected.",
        reason: {
            label: "Reason",
            placeholder: "Optional. {userName} will see this message.",
        },
        adminOnly: "Reserved to admins",
        cancel: "Cancel",
        hint: {
            block: "Stop seeing and hearing them. Only for you, and reversible.",
            report: "Alert the administrators.",
            remove: "Remove them from this conversation. They stay on the map.",
            kick: "Disconnect them now. They may come back.",
            ban: "Disconnect them for good.",
        },
        remove: {
            title: "Remove",
            content:
                "{userName} leaves this conversation right away and stops broadcasting if they are live. They stay on the map.",
            submit: "Remove",
            confirmTitle: "Remove {userName}",
        },
        kick: {
            title: "Kick",
            content: "{userName} is disconnected right away, and may come back later.",
            submit: "Kick",
            confirmTitle: "Kick {userName}",
        },
        ban: {
            title: "Ban from the world",
            content: "{userName} is disconnected and will not be able to join this world again with this account.",
            submit: "Ban",
            confirmTitle: "Ban {userName}?",
            confirmContent:
                'An administrator can lift the ban later from the "Banned users" page of the menu, if this world has one, or from the back office.',
            scope: {
                account: "This account",
                ip: "This account and its IP address",
                ipHint: "Also blocks new accounts from the same connection, and everyone who shares it (an office, a school…).",
                ipUnknown: "Unavailable: this user is not connected any more.",
                ipShared: "Unavailable: you share this IP address and would lock yourself out.",
                loading: "Checking who shares this IP address…",
                error: "Unavailable: could not check who shares this IP address.",
                nobody: "Nobody else is connected to this world from this IP address right now. Someone who comes back later from it will be locked out too.",
                others: "Also locked out, connected to this world from this IP address right now ({count}):",
                submitWithOthers: "Ban these {count} people",
            },
        },
    },
    kicked: {
        title: "KICKED",
        subtitle: "A moderator kicked you from this map",
    },
    banned: {
        title: "BANNED",
        subtitle: "You were banned from this workspace",
        details: "If you need more information, please contact your workspace administrator.",
    },
    reasonGiven: "Reason: {reason}",
};

export default report;
