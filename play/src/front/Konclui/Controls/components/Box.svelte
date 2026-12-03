<script lang="ts">
    import type { Snippet } from "svelte";
    import type { HTMLAttributes } from "svelte/elements";

    /**
     * The shared box (`.k-box` in libs/tailwind/style/konclui.css): a tray that holds bordered panels, with an optional
     * header and footer on the tray. It only applies the classes and wires the heading to the box; every size and colour
     * is the stylesheet's, so there is no `class` prop to fork the look. Put the content in `BoxPanel`s, or, with
     * `dense`, put rows straight in: a dense box is one bordered card divided by hairlines (the look of a settings group).
     *
     * With a `title` the box is a `section` named by its heading. Without one it is a plain `div`: name it with
     * `aria-label` if it is a landmark of its own.
     */
    interface Props extends Omit<HTMLAttributes<HTMLElement>, "children" | "class" | "title"> {
        /** The heading of the box, shown on the tray. */
        title?: string;
        /** One line under the title, linked to the box as its description. */
        note?: string;
        /** The heading level of `title`, from where the box sits in the page. 3 under a dialog's h2. */
        level?: 2 | 3 | 4;
        /** Padding of the panels and bars, and the space between panels: the default when absent. */
        density?: "xs" | "sm" | "lg";
        /** Joins consecutive panels into one block with a shared border. */
        stacked?: boolean;
        /** Takes the tray's padding away: the box is the one card, and its children sit flush. */
        dense?: boolean;
        /** More in the header, after the title and the note: an action at the end of the heading. */
        header?: Snippet;
        /** The footer bar, under the panels. */
        footer?: Snippet;
        children: Snippet;
    }

    let {
        title,
        note,
        level = 3,
        density,
        stacked = false,
        dense = false,
        header,
        footer,
        children,
        ...rest
    }: Props = $props();

    const id = $props.id();
</script>

<svelte:element
    this={title ? "section" : "div"}
    class="k-box"
    class:k-box-stacked={stacked}
    class:k-box-dense={dense}
    data-density={density}
    aria-labelledby={title ? `${id}-title` : undefined}
    aria-describedby={note ? `${id}-note` : undefined}
    {...rest}
>
    {#if title || note || header}
        <div class="k-box-header">
            {#if title}
                <svelte:element this={`h${level}`} class="k-box-title" id="{id}-title">{title}</svelte:element>
            {/if}
            {#if note}
                <p class="k-box-note" id="{id}-note">{note}</p>
            {/if}
            {@render header?.()}
        </div>
    {/if}
    {@render children()}
    {#if footer}
        <div class="k-box-footer">{@render footer()}</div>
    {/if}
</svelte:element>
