import test from "node:test";
import assert from "node:assert/strict";
import { alphaToClipPath } from "../index.mjs";

function imageDataLike(width, height, alphaGrid) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const pixel = (y * width + x) * 4;
      data[pixel + 3] = alphaGrid[y][x];
    }
  }
  return { width, height, data };
}

test("single opaque pixel produces a square path", () => {
  const src = imageDataLike(1, 1, [[255]]);
  const result = alphaToClipPath(src);
  assert.equal(result.path, "M0 0 L1 0 L1 1 L0 1 Z");
});

test("threshold keeps semi-transparent pixel when it matches", () => {
  const src = imageDataLike(2, 1, [[64, 0]]);
  const result = alphaToClipPath(src, { alphaThreshold: 64 });
  assert.equal(result.path, "M0 0 L1 0 L1 1 L0 1 Z");
});

test("diagonal pixels produce separate loops", () => {
  const src = imageDataLike(2, 2, [
    [255, 0],
    [0, 255]
  ]);
  const result = alphaToClipPath(src);
  assert.equal(result.loops.length, 2);
  assert.match(result.path, /^M/);
});

test("empty alpha returns empty path", () => {
  const src = imageDataLike(2, 2, [
    [0, 0],
    [0, 0]
  ]);
  const result = alphaToClipPath(src);
  assert.equal(result.path, "");
});
