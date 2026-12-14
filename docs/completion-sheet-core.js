// Box coordinates and mask rows follow the image, with the origin at top left.
// completion-core.imagePoint applies the direction convention of each view.
const MASK_LIMIT = 192;
const MAX_REGIONS = 24;
const MIN_SIDE = 6;

function readInk(rgba, width, height, crop, threshold) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 ||
      rgba?.length !== width * height * 4 || !Number.isFinite(threshold)) {
    throw new Error('图片数据无效。请重新选择清晰的两视图。');
  }
  if (!crop || ![crop.x, crop.y, crop.w, crop.h].every(Number.isFinite)) {
    throw new Error('请在图纸上框选一幅完整视图。');
  }
  const x = Math.max(0, Math.floor(crop.x));
  const y = Math.max(0, Math.floor(crop.y));
  const w = Math.min(width, Math.ceil(crop.x + crop.w)) - x;
  const h = Math.min(height, Math.ceil(crop.y + crop.h)) - y;
  if (w < MIN_SIDE || h < MIN_SIDE) throw new Error('选区太小。请框住视图的完整外轮廓。');
  const ink = new Uint8Array(w * h);
  for (let row = 0; row < h; row++) {
    let i = ((y + row) * width + x) * 4;
    for (let col = 0; col < w; col++, i += 4) {
      const gray = .2126 * rgba[i] + .7152 * rgba[i + 1] + .0722 * rgba[i + 2];
      if (255 - (255 - gray) * rgba[i + 3] / 255 < threshold) ink[row * w + col] = 1;
    }
  }
  return {ink, w, h, x, y};
}

// Keep diagonally connected strokes together. A size filter discards individual
// specks, dimension leaders and narrow characters before testing for closure.
function components({ink, w, h}) {
  const labels = new Int32Array(ink.length);
  const queue = new Int32Array(ink.length);
  const regions = [];
  let label = 0;
  for (let start = 0; start < ink.length; start++) {
    if (!ink[start] || labels[start]) continue;
    let left = w, top = h, right = 0, bottom = 0;
    labels[start] = ++label;
    queue[0] = start;
    let end = 1;
    for (let pos = 0; pos < end; pos++) {
      const i = queue[pos], x = i % w, y = Math.floor(i / w);
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
      for (let row = Math.max(y - 1, 0); row <= Math.min(y + 1, h - 1); row++) {
        for (let col = Math.max(x - 1, 0); col <= Math.min(x + 1, w - 1); col++) {
          const index = row * w + col;
          if (!ink[index] || labels[index]) continue;
          labels[index] = label;
          queue[end++] = index;
        }
      }
    }
    const box = {x: left, y: top, w: right - left + 1, h: bottom - top + 1};
    if (Math.min(box.w, box.h) >= MIN_SIDE && end >= box.w + box.h) regions.push({label, box});
  }
  regions.sort((a, b) => b.box.w * b.box.h - a.box.w * a.box.h);
  return {regions: regions.slice(0, MAX_REGIONS), labels, queue};
}

function fillEnclosed(bits, w, h, queue) {
  // Mark the exterior from every unpainted border pixel. This works even for
  // crops whose outside strokes lie exactly on the four edges.
  let end = 0;
  function visit(i) {
    if (bits[i] !== 0) return;
    bits[i] = 2;
    queue[end++] = i;
  }
  for (let x = 0; x < w; x++) {
    visit(x);
    visit((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    visit(y * w);
    visit(y * w + w - 1);
  }
  for (let next = 0; next < end; next++) {
    const i = queue[next];
    if (i % w) visit(i - 1);
    if (i % w < w - 1) visit(i + 1);
    if (i >= w) visit(i - w);
    if (i < (h - 1) * w) visit(i + w);
  }
  let enclosed = 0;
  for (let i = 0; i < bits.length; i++) {
    if (bits[i] === 0) enclosed++;
    bits[i] = bits[i] === 2 ? 0 : 1;
  }
  return enclosed;
}

function trimLeaders(box, bits, count) {
  // Projection guides sometimes touch the contour and extend into its margin.
  // Ignore sustained sparse margins, keeping short tips of rounded outlines.
  const columns = new Uint32Array(box.w), rows = new Uint32Array(box.h);
  const limit = Math.max(1, Math.floor(Math.min(box.w, box.h) * .03));
  for (let i = 0; i < bits.length; i++) {
    if (!bits[i]) continue;
    columns[i % box.w]++;
    rows[Math.floor(i / box.w)]++;
  }
  function bounds(profile) {
    let start = 0, end = profile.length;
    while (start < end && profile[start] <= limit) start++;
    while (end > start && profile[end - 1] <= limit) end--;
    if (end - start < MIN_SIDE) return [0, profile.length];
    return [start >= 3 ? start : 0, profile.length - end >= 3 ? end : profile.length];
  }
  const [x, endX] = bounds(columns), [y, endY] = bounds(rows);
  const w = endX - x, h = endY - y;
  if (w === box.w && h === box.h) return {box, bits, count};
  const trimmed = new Uint8Array(w * h);
  for (let row = 0; row < h; row++) {
    const index = (row + y) * box.w + x;
    trimmed.set(bits.subarray(index, index + w), row * w);
  }
  return {
    box: {x: box.x + x, y: box.y + y, w, h},
    bits: trimmed,
    count: trimmed.reduce((sum, bit) => sum + bit, 0),
  };
}

function findFigures(image, solid = false) {
  const {regions, labels, queue} = components(image);
  const figures = [];
  for (const {label, box} of regions) {
    const {w, h} = box;
    const bits = new Uint8Array(w * h);
    // Largest square of solid ink distinguishes a filled silhouette from an
    // unclosed polyline with only a thin stroke and no enclosed background.
    const squares = new Uint32Array(w + 1);
    let largest = 0, painted = 0;
    for (let y = 0; y < h; y++) {
      let diagonal = 0;
      const row = (box.y + y) * image.w + box.x;
      for (let x = 0; x < w; x++) {
        const above = squares[x + 1];
        if (labels[row + x] === label) {
          bits[y * w + x] = 1;
          painted++;
          squares[x + 1] = 1 + Math.min(above, diagonal, squares[x]);
          largest = Math.max(largest, squares[x + 1]);
        } else {
          squares[x + 1] = 0;
        }
        diagonal = above;
      }
    }
    const enclosed = solid ? 0 : fillEnclosed(bits, w, h, queue);
    const dense = largest >= Math.max(3, Math.min(w, h) * .12) && painted >= w * h * .13;
    if (!dense && enclosed < Math.max(4, w * h * .04)) continue;
    const count = enclosed + painted;
    const position = {x: image.x + box.x, y: image.y + box.y, w, h};
    figures.push(trimLeaders(position, bits, count));
  }
  return figures.sort((a, b) => b.count - a.count);
}

function describePair(first, second) {
  const [a, b] = [first.box, second.box].sort((p, q) => p.x - q.x);
  const overlapX = Math.min(a.x + a.w, b.x + b.w) - b.x;
  const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  if (overlapX > 0 && overlapY > 0) return null;
  let boxes, target, sizes;
  if (overlapX <= 0 && overlapY <= 0 && a.y > b.y) {
    boxes = [a, b];
    target = 'front';
    sizes = [a.h, b.w];
  } else if (overlapX <= 0 && overlapY >= overlapX) {
    boxes = [a, b];
    target = 'top';
    sizes = [a.h, b.h];
  } else {
    boxes = [a, b].sort((p, q) => p.y - q.y);
    target = 'left';
    sizes = [a.w, b.w];
  }
  const match = Math.min(...sizes) / Math.max(...sizes);
  const score = Math.sqrt(first.count * second.count) * match;
  return {boxes, target, score, match};
}

function bestPair(figures) {
  let best = null;
  for (let i = 0; i < figures.length; i++) {
    for (const other of figures.slice(i + 1)) {
      const pair = describePair(figures[i], other);
      if (pair && (!best || pair.score > best.score)) best = pair;
    }
  }
  return best;
}

// A projection line can join two otherwise separate figures. Look for a
// sustained quiet band, then verify that each side still closes on its own.
function findDividers({ink, w, h}, vertical) {
  const size = vertical ? w : h;
  const bars = new Uint32Array(size);
  for (let i = 0; i < ink.length; i++) {
    if (ink[i]) bars[vertical ? i % w : Math.floor(i / w)]++;
  }
  const limit = Math.max(1, Math.floor((vertical ? h : w) * .008));
  const gaps = [];
  let start = 0;
  for (let i = 0; i < size; i++) {
    if (bars[i] <= limit) continue;
    if (start > 0 && i - start >= Math.max(3, size * .02)) {
      gaps.push({cut: Math.floor((start + i) / 2), width: i - start});
    }
    start = i + 1;
  }
  return gaps.sort((a, b) => b.width - a.width).slice(0, 2);
}

export function detectSheetViews(rgba, w, h, threshold = 165) {
  const sheet = readInk(rgba, w, h, {x: 0, y: 0, w, h}, threshold);
  const figures = findFigures(sheet);
  let best = bestPair(figures);
  let warning = '';
  if (!best || best.match < .65) {
    for (const vertical of [true, false]) {
      for (const {cut} of findDividers(sheet, vertical)) {
        const crops = vertical
          ? [{x: 0, y: 0, w: cut, h}, {x: cut, y: 0, w: w - cut, h}]
          : [{x: 0, y: 0, w, h: cut}, {x: 0, y: cut, w, h: h - cut}];
        const parts = crops.map(crop => findFigures(readInk(rgba, w, h, crop, threshold))[0]);
        if (!parts[0] || !parts[1]) continue;
        const pair = describePair(...parts);
        if (pair && (!best || pair.score > best.score)) {
          best = pair;
          warning = '图中有跨视图的细线。请核对两个选框和视图方向。';
        }
      }
    }
  }
  if (!best) throw new Error('没有找到两幅独立的闭合轮廓。请分别框选两幅视图，避开图框和尺寸文字。');
  if (best.match < .85) warning = '两幅图的共用尺寸相差较大。请核对视图方向、比例和框选范围。';
  return {boxes: best.boxes, target: best.target, warning};
}

export function readSheetView(rgba, w, h, box, threshold = 165, solid = false) {
  const image = readInk(rgba, w, h, box, threshold);
  const figure = findFigures(image, solid)[0];
  if (!figure) {
    throw new Error(solid ? '选区内没有清晰的实心图形。可切换到闭合线稿，或重新框选。' :
      '选区内没有可用的闭合轮廓。请检查线条缺口、调整阈值或重新框选。');
  }
  const {box: trimmed, bits} = figure;
  const factor = Math.min(1, MASK_LIMIT / Math.max(trimmed.w, trimmed.h));
  const width = Math.max(1, Math.round(trimmed.w * factor));
  const height = Math.max(1, Math.round(trimmed.h * factor));
  const output = new Array(width * height);
  for (let y = 0; y < height; y++) {
    const row = Math.floor((y + .5) * trimmed.h / height) * trimmed.w;
    for (let x = 0; x < width; x++) {
      output[y * width + x] = bits[row + Math.floor((x + .5) * trimmed.w / width)];
    }
  }
  return {box: trimmed, mask: {w: width, h: height, bits: output}};
}
