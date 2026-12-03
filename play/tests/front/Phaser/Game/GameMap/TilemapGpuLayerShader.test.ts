import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const REPO_ROOT = path.resolve(import.meta.dirname, "../../../../../..");

const SHADER_FILES = [
    {
        name: "TilemapGPULayer-frag.js",
        relativePath: "node_modules/phaser/src/renderer/webgl/shaders/TilemapGPULayer-frag.js",
        isJsArray: true,
    },
    {
        name: "TilemapGPULayer.frag",
        relativePath: "node_modules/phaser/src/renderer/webgl/shaders/src/TilemapGPULayer.frag",
        isJsArray: false,
    },
    {
        name: "phaser.esm.js",
        relativePath: "node_modules/phaser/dist/phaser.esm.js",
        isJsArray: true,
    },
] as const;

function extractShaderSource(fileContent: string, isJsArray: boolean): string {
    if (!isJsArray) {
        return fileContent;
    }

    const startMarker = "'vec4 texelBytes (vec4 texel)'";
    const endMarker = "'vec2 getTileTexelCoord (Tile tile)'";
    const startIndex = fileContent.indexOf(startMarker);
    const endIndex = fileContent.indexOf(endMarker, startIndex);

    if (startIndex === -1 || endIndex === -1) {
        throw new Error("Could not locate TilemapGPULayer fragment shader section");
    }

    return fileContent
        .slice(startIndex, endIndex)
        .split(/\r?\n/)
        .map((line) => {
            const match = /^\s*'(.*)',\s*$/.exec(line);
            return match ? match[1] : line;
        })
        .join("\n");
}

function extractFunctionBody(shaderSource: string, signature: string): string {
    const start = shaderSource.indexOf(signature);
    if (start === -1) {
        throw new Error(`Missing function signature: ${signature}`);
    }

    const openBrace = shaderSource.indexOf("{", start);
    if (openBrace === -1) {
        throw new Error(`Missing opening brace for: ${signature}`);
    }

    let depth = 0;
    for (let i = openBrace; i < shaderSource.length; i++) {
        if (shaderSource[i] === "{") {
            depth++;
        } else if (shaderSource[i] === "}") {
            depth--;
            if (depth === 0) {
                return shaderSource.slice(start, i + 1);
            }
        }
    }

    throw new Error(`Unterminated function body for: ${signature}`);
}

/**
 * Models GLSL `indexToGrid(float index, float width)` under IEEE-754 float32
 * approximate reciprocal multiplication (`floor(f32(f32(index + 0.5) * recip))`).
 */
function indexToGridFloat32(index: number, width: number, reciprocal: number): [number, number] {
    const shifted = Math.fround(index + 0.5);
    const quotient = Math.fround(shifted * reciprocal);
    const row = Math.floor(quotient);
    const col = Math.fround(index - Math.fround(row * width));
    return [col, row];
}

describe("TilemapGPULayer shader indexToGrid (Phaser PR #7349)", () => {
    describe.each(SHADER_FILES)("$name", ({ relativePath, isJsArray }) => {
        const absolutePath = path.join(REPO_ROOT, relativePath);
        const content = fs.readFileSync(absolutePath, "utf8");
        const shaderSource = extractShaderSource(content, isJsArray);

        it("defines indexToGrid(float index, float width) using floor((index + 0.5) / width)", () => {
            const fn = extractFunctionBody(shaderSource, "vec2 indexToGrid (float index, float width)");
            expect(fn).toContain("float row = floor((index + 0.5) / width);");
            expect(fn).toContain("return vec2(index - row * width, row);");
        });

        it("uses indexToGrid in getFrameCorner instead of mod/floor on uTileColumns", () => {
            const fn = extractFunctionBody(shaderSource, "vec2 getFrameCorner (float index)");
            expect(fn).toContain("vec2 xy = indexToGrid(index, uTileColumns);");
            expect(fn).not.toContain("mod(index, uTileColumns)");
            expect(fn).not.toContain("floor(index / uTileColumns)");
        });

        it("uses indexToGrid at all four lookup sites in animationIndex instead of mod/floor on animTextureWidth", () => {
            const fn = extractFunctionBody(shaderSource, "float animationIndex (float index)");
            expect(fn).toContain("vec2 index2D = indexToGrid(index, animTextureWidth);");
            expect(fn).toContain("index2D = indexToGrid(index + 1.0, animTextureWidth);");

            const animIndexCalls = fn.match(/index2D\s*=\s*indexToGrid\(animIndex,\s*animTextureWidth\);/g) ?? [];
            expect(animIndexCalls).toHaveLength(2);

            expect(fn).not.toMatch(/mod\([^\n]*animTextureWidth/);
            expect(fn).not.toMatch(/floor\([^\n]*animTextureWidth/);
        });
    });

    it("resolves exact multiples of width to column 0 without off-by-one row wrap under float32 reciprocal multiplication", () => {
        let naiveFailures = 0;
        let fixedFailures = 0;

        for (let width = 1; width <= 64; width++) {
            const float32Recip = Math.fround(1 / width);
            const approxBelowRecip = Math.fround(float32Recip * Math.fround(1 - 1e-7));

            for (let row = 0; row < 64; row++) {
                for (let col = 0; col < width; col++) {
                    const index = row * width + col;

                    const naiveRow = Math.floor(Math.fround(index * float32Recip));
                    const naiveCol = index - naiveRow * width;
                    if (naiveRow !== row || naiveCol !== col) {
                        naiveFailures++;
                    }

                    for (const recip of [float32Recip, approxBelowRecip]) {
                        const [fixedCol, fixedRow] = indexToGridFloat32(index, width, recip);
                        if (fixedCol !== col || fixedRow !== row) {
                            fixedFailures++;
                        }
                    }
                }
            }
        }

        // Proves naive floor(index / width) fails on real IEEE-754 float32 reciprocals (e.g. 41 / 41 == 0.99999994)
        expect(naiveFailures).toBeGreaterThan(0);
        expect(fixedFailures).toBe(0);

        // Exact IEEE-754 float32 reciprocal failure case (width=41, index=41 -> 0.99999994)
        const recip41 = Math.fround(1 / 41);
        expect(Math.floor(Math.fround(41 * recip41))).toBe(0);
        expect(indexToGridFloat32(41, 41, recip41)).toEqual([0, 1]);

        // GPU 1-ULP approximate reciprocal edge case from Phaser PR #7349 (15.0 / 15.0 == 0.99999994)
        const approxRecip15 = Math.fround(Math.fround(1 / 15) * Math.fround(1 - 1e-7));
        expect(Math.floor(Math.fround(15 * approxRecip15))).toBe(0);
        expect(indexToGridFloat32(15, 15, approxRecip15)).toEqual([0, 1]);
    });
});
