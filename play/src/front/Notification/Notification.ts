// No `image`: that slot is the large hero picture of a notification, and a logo is not artwork for it.
export const defaultOptions = {
    icon: "/static/images/konclui/icon-192x192.png",
    badge: "/static/images/konclui/icon-192x192.png",
};

export interface NotificationWA {
    sendNotification: () => Promise<void>;
}

export const TIME_NOTIFYING_MILLISECOND = 10000;

let missingNotificationApiReported = false;

/**
 * False where the browser has no `Notification` global (Safari on an iPhone outside an installed web app).
 * Reading `Notification.permission` there throws a ReferenceError, which used to skip the in-app banner and the
 * mention mark of the incoming message. The absence is reported once, not on every message.
 */
export function browserNotificationsAvailable(): boolean {
    if (typeof Notification !== "undefined") {
        return true;
    }
    if (!missingNotificationApiReported) {
        missingNotificationApiReported = true;
        console.warn("This browser has no Notification API: system notifications are off, in-app ones still show.");
    }
    return false;
}
