<script lang="ts">
    import { untrack } from "svelte";
    import type { WokaData, WokaTexture } from "./WokaTypes";

    interface Props {
        selectedTextures: Record<string, string>;
        wokaData?: WokaData | null;
        canvasSize?: number;
        direction?: number;
        getTextureUrl?: (url: string) => string;
        classList?: string;
    }

    let {
        selectedTextures,
        wokaData = null,
        canvasSize = 64,
        direction = 0,
        getTextureUrl = (url) => url,
        classList = "",
    }: Props = $props();

    const bodyPartOrder = ["body", "eyes", "hair", "clothes", "hat", "accessory", "woka"];

    let canvas: HTMLCanvasElement = $state()!;
    let ctx: CanvasRenderingContext2D | null = null;
    let images: Record<string, HTMLImageElement> = {};

    function findTextureUrl(bodyPart: string): string | null {
        const textureId = selectedTextures?.[bodyPart];
        if (!textureId || !wokaData?.[bodyPart]?.collections) return null;
        for (const collection of wokaData[bodyPart].collections) {
            const texture = collection.textures.find((t: WokaTexture) => t.id === textureId);
            if (texture) return getTextureUrl(texture.url);
        }
        return null;
    }

    function draw(drawDirection: number, size: number) {
        if (!ctx) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingEnabled = false;
        for (const part of bodyPartOrder) {
            const img = images[part];
            if (img && img.complete && img.naturalWidth > 0) {
                ctx.drawImage(img, 0, drawDirection * 32, 32, 32, 0, 0, size, size);
            }
        }
    }

    $effect(() => {
        const textures = bodyPartOrder.map((part) => ({ part, url: findTextureUrl(part) }));
        let active = true;
        images = {};
        for (const { part, url } of textures) {
            if (!url) continue;
            const img = new window.Image();
            images[part] = img;
            img.onload = img.onerror = () => {
                if (active) untrack(() => draw(direction, canvasSize));
            };
            // An invalid crossorigin value was previously interpreted by browsers as anonymous.
            img.crossOrigin = "anonymous";
            img.src = url;
        }
        untrack(() => draw(direction, canvasSize));

        return () => {
            active = false;
            for (const img of Object.values(images)) {
                img.onload = img.onerror = null;
            }
        };
    });

    $effect(() => {
        ctx = canvas?.getContext("2d") ?? null;
        draw(direction, canvasSize);
    });
</script>

<canvas
    bind:this={canvas}
    width={canvasSize}
    height={canvasSize}
    style="image-rendering: pixelated;"
    class={classList}
    aria-hidden="true"
></canvas>
