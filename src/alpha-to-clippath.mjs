function clampThreshold(alphaThreshold) {
  if (Number.isNaN(alphaThreshold) || !Number.isFinite(alphaThreshold)) {
    throw new TypeError("alphaThreshold must be a finite number");
  }
  return Math.max(0, Math.min(255, alphaThreshold));
}

function isImageDataLike(value) {
  return (
    value != null &&
    typeof value === "object" &&
    typeof value.width === "number" &&
    typeof value.height === "number" &&
    value.data != null &&
    typeof value.data.length === "number"
  );
}

function createCanvas(width, height) {
  if (typeof OffscreenCanvas !== "undefined") {
    return new OffscreenCanvas(width, height);
  }
  if (typeof document !== "undefined" && typeof document.createElement === "function") {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }
  throw new Error("No canvas implementation found. Pass ImageData-like data in this environment.");
}

function getImageDataFromSource(source) {
  if (isImageDataLike(source)) {
    return source;
  }

  if (source == null || typeof source !== "object") {
    throw new TypeError("source must be an image or ImageData-like object");
  }

  const width = source.width;
  const height = source.height;
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new TypeError("source has invalid dimensions");
  }

  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    throw new Error("Could not get 2D context");
  }

  context.clearRect(0, 0, width, height);
  context.drawImage(source, 0, 0);
  return context.getImageData(0, 0, width, height);
}

function buildMask(imageData, alphaThreshold) {
  const width = imageData.width;
  const height = imageData.height;
  const data = imageData.data;
  const mask = new Uint8Array(width * height);

  let hasFilled = false;
  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    const filled = data[i + 3] >= alphaThreshold ? 1 : 0;
    mask[p] = filled;
    if (filled) {
      hasFilled = true;
    }
  }
  return { mask, width, height, hasFilled };
}

function edgeKey(x, y) {
  return `${x},${y}`;
}

function buildEdges(mask, width, height) {
  const edges = [];

  const at = (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) {
      return 0;
    }
    return mask[y * width + x];
  };

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!at(x, y)) {
        continue;
      }

      if (!at(x, y - 1)) {
        edges.push({ start: [x, y], end: [x + 1, y] });
      }
      if (!at(x + 1, y)) {
        edges.push({ start: [x + 1, y], end: [x + 1, y + 1] });
      }
      if (!at(x, y + 1)) {
        edges.push({ start: [x + 1, y + 1], end: [x, y + 1] });
      }
      if (!at(x - 1, y)) {
        edges.push({ start: [x, y + 1], end: [x, y] });
      }
    }
  }

  return edges;
}

function simplifyPolyline(points) {
  if (points.length <= 2) {
    return points;
  }

  const simplified = [];
  const n = points.length;

  for (let i = 0; i < n; i += 1) {
    const prev = points[(i - 1 + n) % n];
    const curr = points[i];
    const next = points[(i + 1) % n];

    const dx1 = curr[0] - prev[0];
    const dy1 = curr[1] - prev[1];
    const dx2 = next[0] - curr[0];
    const dy2 = next[1] - curr[1];

    const collinear = dx1 * dy2 === dy1 * dx2;
    if (!collinear) {
      simplified.push(curr);
    }
  }

  return simplified.length >= 3 ? simplified : points;
}

function polygonArea(points) {
  let area2 = 0;
  for (let i = 0; i < points.length; i += 1) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
    area2 += x1 * y2 - x2 * y1;
  }
  return Math.abs(area2) * 0.5;
}

function buildLoops(edges, { simplify = true, minArea = 0 } = {}) {
  const byStart = new Map();
  for (let i = 0; i < edges.length; i += 1) {
    const startKey = edgeKey(edges[i].start[0], edges[i].start[1]);
    let arr = byStart.get(startKey);
    if (!arr) {
      arr = [];
      byStart.set(startKey, arr);
    }
    arr.push(i);
  }

  const visited = new Uint8Array(edges.length);
  const loops = [];

  for (let i = 0; i < edges.length; i += 1) {
    if (visited[i]) {
      continue;
    }

    let edgeIndex = i;
    const points = [];

    while (!visited[edgeIndex]) {
      visited[edgeIndex] = 1;
      const edge = edges[edgeIndex];
      points.push(edge.start);

      const nextKey = edgeKey(edge.end[0], edge.end[1]);
      const candidates = byStart.get(nextKey) || [];
      let nextEdgeIndex = -1;
      for (let c = 0; c < candidates.length; c += 1) {
        if (!visited[candidates[c]]) {
          nextEdgeIndex = candidates[c];
          break;
        }
      }

      if (nextEdgeIndex === -1) {
        break;
      }
      edgeIndex = nextEdgeIndex;
    }

    if (points.length < 3) {
      continue;
    }

    const candidate = simplify ? simplifyPolyline(points) : points;
    if (candidate.length < 3) {
      continue;
    }

    if (polygonArea(candidate) < minArea) {
      continue;
    }

    loops.push(candidate);
  }

  return loops;
}

function formatNumber(value, precision) {
  if (precision == null) {
    return String(value);
  }
  const factor = 10 ** precision;
  const rounded = Math.round(value * factor) / factor;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function loopsToPath(loops, { scale = 1, precision = null } = {}) {
  if (!loops.length) {
    return "";
  }

  const chunks = [];
  for (let i = 0; i < loops.length; i += 1) {
    const loop = loops[i];
    const [startX, startY] = loop[0];
    chunks.push(
      "M",
      formatNumber(startX * scale, precision),
      " ",
      formatNumber(startY * scale, precision)
    );

    for (let j = 1; j < loop.length; j += 1) {
      const [x, y] = loop[j];
      chunks.push(
        " L",
        formatNumber(x * scale, precision),
        " ",
        formatNumber(y * scale, precision)
      );
    }
    chunks.push(" Z");
  }

  return chunks.join("");
}

function createSvgMarkup(pathData, width, height, { scale = 1 } = {}) {
  const outWidth = width * scale;
  const outHeight = height * scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${outWidth} ${outHeight}"><path d="${pathData}"/></svg>`;
}

function alphaToClipPath(source, options = {}) {
  const {
    alphaThreshold = 1,
    simplify = true,
    minArea = 0,
    scale = 1,
    precision = null
  } = options;

  const threshold = clampThreshold(alphaThreshold);
  if (!Number.isFinite(scale) || scale <= 0) {
    throw new TypeError("scale must be a positive number");
  }
  if (!Number.isFinite(minArea) || minArea < 0) {
    throw new TypeError("minArea must be a non-negative number");
  }
  if (precision != null && (!Number.isInteger(precision) || precision < 0 || precision > 10)) {
    throw new TypeError("precision must be an integer between 0 and 10");
  }

  const imageData = getImageDataFromSource(source);
  const { mask, width, height, hasFilled } = buildMask(imageData, threshold);
  if (!hasFilled) {
    return {
      path: "",
      loops: [],
      width,
      height,
      viewBox: `0 0 ${width * scale} ${height * scale}`,
      svg: createSvgMarkup("", width, height, { scale })
    };
  }

  const edges = buildEdges(mask, width, height);
  const loops = buildLoops(edges, { simplify, minArea });
  const path = loopsToPath(loops, { scale, precision });

  return {
    path,
    loops,
    width,
    height,
    viewBox: `0 0 ${width * scale} ${height * scale}`,
    svg: createSvgMarkup(path, width, height, { scale })
  };
}

export { alphaToClipPath };
