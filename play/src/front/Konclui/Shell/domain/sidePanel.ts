/** What the side panel of the shell shows. */
export type SidePanelView = "people" | "conversation" | "closed";

/**
 * `chatVisible` comes from the chat, which the panel shows as the conversation. `peopleOpen` and `rosterNoticeOpen`
 * are the shell's own: the people panel is drawn by the shell and borrows nothing from the chat, so opening it does not
 * make the chat visible, and a message that arrives meanwhile is signalled as one that nobody is reading.
 */
export interface SidePanelState {
    readonly chatVisible: boolean;
    readonly peopleOpen: boolean;
    /** The room has no people list and the panel says so. */
    readonly rosterNoticeOpen: boolean;
}

export function sidePanelView(state: SidePanelState): SidePanelView {
    if (state.chatVisible) return "conversation";
    return state.peopleOpen || state.rosterNoticeOpen ? "people" : "closed";
}

/** From this window width up the shell draws the rail beside the game; below it the panel is a sheet over it. */
export function isWideScreen(windowWidth: number): boolean {
    return windowWidth >= 768;
}

/** What a room configures of its people list. */
export interface RosterLists {
    readonly onlineListEnabled: boolean;
}

/**
 * The people panel lists who is online, which a room can turn off. The disconnected members the chat's user list also
 * held are not people who are here, and the panel does not list them.
 */
export function isRosterAvailable(lists: RosterLists): boolean {
    return lists.onlineListEnabled;
}

/** What opening the people view does: the list, the notice that the room has none, or nothing. */
export type PeopleOpening = "list" | "notice" | "nothing";

/**
 * A room without a people list answers the user who asks for it with a notice. Entering that room opens nothing:
 * nobody asked, and a panel that opens by itself to say a list is missing only takes room from the game.
 */
export function peopleOpening(rosterAvailable: boolean, requestedByUser: boolean): PeopleOpening {
    if (rosterAvailable) return "list";
    return requestedByUser ? "notice" : "nothing";
}

/**
 * Whether a chat that just became visible moves to the conversation.
 *
 * Upstream opens the chat for a message without choosing a tab, so a user list that nobody chose since the chat was
 * last hidden is a leftover (the user opened it, then closed the chat), and showing it would hide the conversation that
 * was just opened. A user list that was chosen is asked for the people instead: the shell shows its own panel.
 */
export function opensOnLeftoverUserList(chat: {
    readonly chatShowsUserList: boolean;
    readonly tabChosenSinceHidden: boolean;
}): boolean {
    return chat.chatShowsUserList && !chat.tabChosenSinceHidden;
}

/** The buttons that open the side panel: two on the rail of a wide screen, one pill on a narrow one. */
export type PanelButton = "people" | "chat" | "mobilePeople";

/** The button that reopens `view`. */
export function panelButtonFor(view: Exclude<SidePanelView, "closed">, wideScreen: boolean): PanelButton {
    if (!wideScreen) return "mobilePeople";
    return view === "conversation" ? "chat" : "people";
}

/** What the page knows when the side panel has just closed. */
export interface PanelClose {
    /** The view the panel showed before it closed, or `closed` when this close was already handled. */
    readonly closedView: SidePanelView;
    /** Whether the focus was inside the panel when it closed. */
    readonly focusWasInPanel: boolean;
    /** Whether the close left the focus on the page itself, so that no other element took it meanwhile. */
    readonly focusIsOnPage: boolean;
    readonly wideScreen: boolean;
}

/**
 * The button that takes the focus after the panel closed, if any.
 *
 * Only a close that removed the focused element hands the focus on. While the user plays, the focus rests on the
 * page, and a button taking it there would swallow the Space and Enter keys of the game.
 */
export function focusAfterClose(close: PanelClose): PanelButton | undefined {
    if (close.closedView === "closed" || !close.focusWasInPanel || !close.focusIsOnPage) return undefined;
    return panelButtonFor(close.closedView, close.wideScreen);
}

/** What the unread badge of the chat button shows: the count, and "99+" past 99, as the dock's badge does. */
export function unreadBadgeText(count: number): string {
    return count > 99 ? "99+" : String(count);
}

/**
 * What the rail's People button says about how many people the world holds. It is built from the pill's own reading
 * (`PillSummary`, which `peoplePillStore` publishes), so the rail and the phone's pill never disagree.
 * - `unavailable`: the world's list has not synchronised yet. There is no number to draw, and zero would be false.
 * - `online`: a real count, the current user included; `nearby` is `undefined` until the scene has read its surroundings.
 */
export type PeopleCount =
    | { readonly kind: "unavailable" }
    | { readonly kind: "online"; readonly online: number; readonly nearby: number | undefined };

/** The pill's summary, as far as the rail needs it: the same three cases, written out so that this file imports no other domain. */
export type PeopleSummary =
    | { readonly kind: "unknown" }
    | { readonly kind: "alone" }
    | { readonly kind: "others"; readonly online: number; readonly nearCount: number | undefined };

export function peopleCount(summary: PeopleSummary): PeopleCount {
    switch (summary.kind) {
        case "unknown":
            return { kind: "unavailable" };
        case "alone":
            // Nobody else is online, so nobody is near: the count is the user alone, and there is no "nearby" to say.
            return { kind: "online", online: 1, nearby: undefined };
        case "others":
            return { kind: "online", online: summary.online, nearby: summary.nearCount };
    }
}

/** What the People button's badge shows: the headcount up to 99 and "99+" past it, or nothing while the count is unavailable. */
export function headcountBadgeText(count: PeopleCount): string | undefined {
    return count.kind === "unavailable" ? undefined : unreadBadgeText(count.online);
}

/** The width of the side panel, its gap included, at its narrowest: a card of 290 px and the 6 px beside it. */
export const PANEL_WIDTH_MIN = 296;
/** The widest the panel grows: a card of 380 px and its gap. The chat reads long lines and links, and 290 px is tight for them. */
export const PANEL_WIDTH_MAX = 386;
/** The share of the window the panel takes while it is between its two limits. */
const PANEL_WIDTH_SHARE = 0.26;

/**
 * How wide the side panel is, gap included, in a window `windowWidth` wide. It grows with the window from 296 px, the
 * width it has had until now, to 386 px, so a wide screen gives the chat a longer line without taking room the map needs:
 * at 1280 px the panel is 333 px and the map keeps the rest.
 *
 * It stays at the narrowest where the card does not float over the map: on a phone the card is a sheet and does not use
 * this width, and beside a co-website the card keeps a column of its own that the page and the game share, so who gets
 * more space there is not decided here.
 *
 * The camera and the HUD follow the panel by measuring the strip it covers (`gameViewportCoveredStart`), not by knowing
 * this number, so a wider panel needs no change to them.
 */
export function sidePanelWidth(windowWidth: number, beside: { readonly coWebsite: boolean }): number {
    if (beside.coWebsite || !isWideScreen(windowWidth)) return PANEL_WIDTH_MIN;
    const wanted = Math.round(windowWidth * PANEL_WIDTH_SHARE);
    return Math.min(PANEL_WIDTH_MAX, Math.max(PANEL_WIDTH_MIN, wanted));
}

/**
 * Whether the finger, or the pen, that lifted from a rail button names it beside it for a moment. A mouse has the hover
 * for that, and a keyboard the focus ring; a touch screen has neither, so the button says what it is as it is used.
 */
export function namesButtonOnRelease(pointerType: string): boolean {
    return pointerType !== "mouse";
}
