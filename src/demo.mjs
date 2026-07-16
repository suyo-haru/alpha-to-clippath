import { alphaToClipPath } from "./alpha-to-clippath.mjs";

/**
 * @type {HTMLImageElement}
 */
const image = document.getElementById("maskImage");
/**
 * @type {HTMLButtonElement}
 */
const button = document.getElementById("bgButton");
/**
 * @type {HTMLDivElement}
 */
const hud = document.getElementById("hud");
/**
 * @type {HTMLInputElement}
 */
const imagepicker = document.getElementById("imageInput");

var blobUrl = null;

let count = 0;
button.addEventListener("click", () => {
  count += 1;
  hud.textContent = `Button clicks: ${count}`;
});

imagepicker.addEventListener("change", (event) => {
  const file = event.target.files[0];
  if (blobUrl) {
    URL.revokeObjectURL(blobUrl);
    blobUrl = null;
  }
  if (file) {
    blobUrl = URL.createObjectURL(file);
    image.src = blobUrl;
    hud.textContent = "Calculating clip-path...";
  }
});

function applyClipPathFromAlpha(img) {
  const { path, svg } = alphaToClipPath(img, {
    alphaThreshold: 1,
    simplify: true,
    minArea: 4
  });

  if (!path) {
    throw new Error("No valid alpha region found in the image.");
  }

  console.log(svg);

  const cssPath = `path('${path}')`;
  img.style.clipPath = cssPath;
  img.style.webkitClipPath = cssPath;
}

image.addEventListener("load", () => {
  if (image.complete && image.naturalWidth > 0) {
    applyClipPathFromAlpha(image);
    hud.textContent = "clip-path applied. Click on the transparent area to interact with the button behind.";
  }
});

image.addEventListener("error", () => {
  hud.textContent = "Failed to load the image.";
});

if (image.complete && image.naturalWidth > 0) {
  applyClipPathFromAlpha(image);
  hud.textContent = "clip-path applied. Click on the transparent area to interact with the button behind.";
}