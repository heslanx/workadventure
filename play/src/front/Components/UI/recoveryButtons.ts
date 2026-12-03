// The look of the buttons of the two screens that tell a member something went wrong (ErrorScreen.svelte and
// ErrorDialog.svelte): one filled recovery action, and quiet or outlined ones beside it. The shape is the shell's
// pill, on its tokens (`--k-*` in libs/tailwind/style/konclui.css), as the avatar and camera screens draw it. They are
// whole strings so that Tailwind's scanner finds every class. `min-h-12`, not `h-12`: a label that wraps at 200 % text
// grows the button instead of spilling out of it; on a narrow screen the buttons fill the row.
const shared =
    "k-focus-ring inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full px-6 py-2 text-base font-semibold sm:w-auto";

/** The way out: the one accent button of the screen. */
export const primaryRecoveryButton = `${shared} border-0 bg-(--k-accent) text-(--k-on-accent) hover:bg-(--k-accent-hover) active:bg-(--k-accent-active)`;

/** A way out that is not the main one (sign out, close this notice): a text button. */
export const quietRecoveryButton = `${shared} border-0 bg-transparent text-(--k-fg-2) hover:bg-(--k-hover) hover:text-(--k-fg)`;

/** The only action of a screen that is waiting by itself: outlined, so that waiting stays the expected thing to do. */
export const outlineRecoveryButton = `${shared} border border-solid border-(--k-border-strong) bg-transparent text-(--k-fg) hover:bg-(--k-hover)`;
