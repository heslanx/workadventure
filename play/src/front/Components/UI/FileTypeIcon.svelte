<script lang="ts">
    import { resolveFileType } from "../../Utils/fileType";

    interface Props {
        fileName?: string;
        mimeType?: string;
        size?: "sm" | "md";
        class?: string;
    }

    let { fileName, mimeType, size = "md", class: className = "" }: Props = $props();
    let info = $derived(resolveFileType(fileName, mimeType));
    let dimensions = $derived(size === "sm" ? { w: 22, h: 26 } : { w: 28, h: 32 });
</script>

<span
    class={["inline-flex items-center justify-center shrink-0 relative select-none", className]}
    data-testid="file-type-icon"
    data-file-category={info.category}
    aria-hidden="true"
>
    <svg width={dimensions.w} height={dimensions.h} viewBox="0 0 28 32" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path
            d="M4 3.5C4 2.11929 5.11929 1 6.5 1H18.2929C18.6907 1 19.0722 1.15804 19.3536 1.43934L24.5607 6.64645C24.842 6.92775 25 7.30928 25 7.70711V28.5C25 29.8807 23.8807 31 22.5 31H6.5C5.11929 31 4 29.8807 4 28.5V3.5Z"
            fill="var(--k-card)"
            stroke="var(--k-border-strong)"
            stroke-width="1.5"
        />
        <path d="M18.5 1.5V6C18.5 6.82843 19.1716 7.5 20 7.5H24.5" stroke="var(--k-border-strong)" stroke-width="1.5" />
        <rect x="1.5" y="15.5" width="25" height="11" rx="3" fill={info.badgeBg} />
        <text
            x="14"
            y="23"
            text-anchor="middle"
            fill={info.badgeFg}
            font-size="7.5"
            font-weight="700"
            font-family="system-ui, -apple-system, sans-serif"
            letter-spacing="0.03em"
        >
            {info.label}
        </text>
    </svg>
</span>
