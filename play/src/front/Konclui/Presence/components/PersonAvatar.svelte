<script lang="ts">
    import { initialsOf, toneOf } from "../domain/personAvatar";

    // Initials on a tone of the name, drawn as the text the name is: names come from other people's browsers, so they
    // never go through `{@html}`. It carries no name of its own: whoever stacks it says in words who the people are.
    // `size` is its width in pixels, and `--avatar-ring` the colour of the surface it stands on, which its ring takes.
    let { name, size = 30 }: { name: string; size?: number } = $props();
</script>

<span class="person-avatar" data-tone={toneOf(name)} style:--avatar-size="{size}px">{initialsOf(name)}</span>

<style>
    .person-avatar {
        display: grid;
        place-items: center;
        flex: none;
        box-sizing: border-box;
        width: var(--avatar-size, 30px);
        height: var(--avatar-size, 30px);
        border-radius: 50%;
        /* The ring is the colour of the surface under the stack, so each avatar reads as cut out of the next. */
        border: 2px solid var(--avatar-ring, var(--k-chrome));
        color: var(--k-fg);
        font-size: 12px;
        font-weight: 700;
        line-height: 1;
        letter-spacing: 0.02em;
        user-select: none;
    }
    /* Six tones, one theme token each (`--k-tone-1` to `--k-tone-6`). Until the theme has them, each takes a fill built from
       the shell's own tokens, dark enough that the initials (`--k-fg`) read at 4.5:1 or more on all of them. */
    .person-avatar[data-tone="0"] {
        background: var(--k-tone-1, var(--k-elevated));
    }
    .person-avatar[data-tone="1"] {
        background: var(--k-tone-2, var(--k-accent-ink));
    }
    .person-avatar[data-tone="2"] {
        background: var(--k-tone-3, var(--k-danger));
    }
    .person-avatar[data-tone="3"] {
        background: var(--k-tone-4, color-mix(in srgb, var(--k-danger) 45%, var(--k-elevated)));
    }
    .person-avatar[data-tone="4"] {
        background: var(--k-tone-5, color-mix(in srgb, var(--k-accent-ink) 55%, var(--k-elevated)));
    }
    .person-avatar[data-tone="5"] {
        background: var(--k-tone-6, color-mix(in srgb, var(--k-danger) 50%, var(--k-accent-ink)));
    }
</style>
