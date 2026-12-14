import {KEYS, VIEW_AXES, VIEW_NAMES, knownViews, rasterizeView, segmentsOf, viewSize} from './completion-core.js?v=20261130-learning-v22';
import {candidateSection, compareOccupancy} from './workshop-reconstruction-core.js?v=20261202-v29';

const AXES = ['x', 'y', 'z'];
const MAX_GRID = 64;
const MAX_DETAIL_SEGMENTS = 512;
const COLORS = ['#bc5327', '#3267ae', '#a5b2c4'];
const NORMAL = {front: 'y', top: 'z', left: 'x'};
const AXIS_LABELS = {x: '长 X', y: '宽 Y', z: '高 Z'};
const escape = value => String(value).replace(/[&<>"']/g, char => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[char]));
const number = value => value.toLocaleString('zh-CN', {maximumFractionDigits: 2});

// The projection engine looks down the positive normal of each view.
// A nonzero depth records the outermost occupied cell along that ray.
function projectCandidate({grid, bits}) {
  const surfaces = Object.fromEntries(KEYS.map(key => {
    const [u, v] = VIEW_AXES[key];
    return [key, {w: grid[u], h: grid[v], bits: new Uint8Array(grid[u] * grid[v])}];
  }));
  let occupied = 0;
  for (let z = 0; z < grid.z; z++) {
    for (let y = 0; y < grid.y; y++) {
      for (let x = 0; x < grid.x; x++) {
        if (!bits[(z * grid.y + y) * grid.x + x]) continue;
        occupied++;
        surfaces.front.bits[z * grid.x + x] = y + 1;
        surfaces.top.bits[y * grid.x + x] = z + 1;
        surfaces.left.bits[z * grid.y + y] = x + 1;
      }
    }
  }
  return {surfaces, occupied};
}

function difference(first, second) {
  const {w, h} = first;
  const bits = new Uint8Array(w * h);
  const counts = [0, 0, 0, 0];
  for (let i = 0; i < bits.length; i++) {
    bits[i] = Number(!!first.bits[i]) + 2 * Number(!!second.bits[i]);
    counts[bits[i]]++;
  }
  const [, onlyA, onlyB, common] = counts;
  return {w, h, bits, onlyA, onlyB, common, changed: onlyA + onlyB};
}

function visibleSteps(first, second) {
  const {w, h} = first;
  // Each interior grid boundary between two visible faces at different depths
  // is a solid step edge of the voxel model. Outer silhouettes are counted separately.
  const vertical = new Uint8Array(w * h);
  const horizontal = new Uint8Array(w * h);
  const counts = [0, 0, 0, 0];
  const examples = [null, null, null, null];
  const hasStep = (surface, a, b) => surface.bits[a] && surface.bits[b] && surface.bits[a] !== surface.bits[b];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const here = y * w + x;
      if (x) {
        const code = Number(!!hasStep(first, here, here - 1)) + 2 * Number(!!hasStep(second, here, here - 1));
        vertical[here] = code;
        counts[code]++;
        examples[code] ??= {fixed: 0, line: x, along: y};
      }
      if (y) {
        const code = Number(!!hasStep(first, here, here - w)) + 2 * Number(!!hasStep(second, here, here - w));
        horizontal[here] = code;
        counts[code]++;
        examples[code] ??= {fixed: 1, line: y, along: x};
      }
    }
  }
  return {w, h, vertical, horizontal, onlyA: counts[1], onlyB: counts[2], exampleA: examples[1], exampleB: examples[2]};
}

function checkDrawnDetails(view, steps, cell) {
  const counts = {onlyA: 0, onlyB: 0, tested: 0, hidden: 0, limited: false};
  for (const entity of view.entities) {
    if (entity.type === 'text' || entity.role !== 'detail') continue;
    if (entity.style === 'hidden') counts.hidden++;
    if (entity.style !== 'solid' || !['line', 'polyline', 'polygon', 'rect'].includes(entity.type)) continue;
    if (counts.tested >= MAX_DETAIL_SEGMENTS) {
      counts.limited = true;
      continue;
    }
    for (const {a, b} of segmentsOf(entity)) {
      if (counts.tested >= MAX_DETAIL_SEGMENTS) {
        counts.limited = true;
        break;
      }
      counts.tested++;
      const start = a.map((coordinate, axis) => coordinate / cell[axis]);
      const end = b.map((coordinate, axis) => coordinate / cell[axis]);
      const fixed = Math.abs(end[0] - start[0]) < Math.abs(end[1] - start[1]) ? 0 : 1;
      const along = 1 - fixed;
      const line = Math.round((start[fixed] + end[fixed]) / 2);
      if (Math.max(Math.abs(start[fixed] - line), Math.abs(end[fixed] - line)) > .2) continue;
      if (line <= 0 || line >= (fixed === 0 ? steps.w : steps.h)) continue;
      const low = Math.min(start[along], end[along]), high = Math.max(start[along], end[along]);
      const length = high - low;
      if (length < .5) continue;
      const limit = fixed === 0 ? steps.h : steps.w;
      const matched = [0, 0, 0, 0];
      for (let i = Math.max(0, Math.floor(low)); i < Math.min(limit, Math.ceil(high)); i++) {
        const code = fixed === 0 ? steps.vertical[i * steps.w + line] : steps.horizontal[line * steps.w + i];
        matched[code] += Math.min(high, i + 1) - Math.max(low, i);
      }
      if (matched[1] >= length * .75 && matched[2] < 1e-9) counts.onlyA++;
      if (matched[2] >= length * .75 && matched[1] < 1e-9) counts.onlyB++;
    }
  }
  return counts;
}

function compareKnownView(doc, inferred, key, first, second) {
  const expected = inferred.knownMasks?.[key] || rasterizeView(doc, key, first.w, first.h);
  const checks = [first, second].map(surface => {
    const comparison = difference(expected, surface);
    const {onlyA: missed, onlyB: extra, common} = comparison;
    return {missed, extra, exact: expected.ready && common > 0 && !missed && !extra};
  });
  const steps = visibleSteps(first, second);
  const cell = viewSize(doc, key).map((size, index) => size / (index === 0 ? first.w : first.h));
  const details = checkDrawnDetails(doc.views[key], steps, cell);
  const locatedEdge = edge => {
    if (!edge) return null;
    const {fixed, line, along} = edge;
    const [u, v] = VIEW_AXES[key];
    return fixed === 0
      ? {[u]: line * cell[0], [v]: (along + .5) * cell[1]}
      : {[u]: (along + .5) * cell[0], [v]: line * cell[1]};
  };
  return {
    key, checks, details,
    stepCountA: steps.onlyA, stepCountB: steps.onlyB,
    edgeA: locatedEdge(steps.exampleA), edgeB: locatedEdge(steps.exampleB),
  };
}

export function analyzeCandidatePair(doc, inferred, indexA = 0, indexB = 1) {
  const list = inferred?.candidates;
  if (!list?.length || !KEYS.includes(doc.target)) return null;
  const validIndex = index => Number.isInteger(index) && index >= 0 && index < list.length;
  if (!validIndex(indexA)) indexA = 0;
  if (!validIndex(indexB) || indexA === indexB) indexB = indexA === 0 ? 1 : 0;
  const first = list[indexA], second = list[indexB];
  if (!second) return {kind: 'single', first: first.name, compatible: first.compatible};
  const grid = first.grid;
  if (!grid || !AXES.every(axis => Number.isInteger(grid[axis]) && grid[axis] > 0 && grid[axis] <= MAX_GRID && grid[axis] === second.grid?.[axis])) return null;
  const cells = grid.x * grid.y * grid.z;
  if (first.bits?.length !== cells || second.bits?.length !== cells) return null;

  const a = projectCandidate(first), b = projectCandidate(second);
  const known = knownViews(doc).map(key => compareKnownView(doc, inferred, key, a.surfaces[key], b.surfaces[key]));
  const target = difference(a.surfaces[doc.target], b.surfaces[doc.target]);
  const {plane, countA, countB} = compareOccupancy(first, second, doc.size);
  let section = null;
  if (plane) {
    const [sliceA, sliceB] = [first, second].map(candidate => {
      const {width, height, cells} = candidateSection(candidate, plane);
      return {w: width, h: height, bits: cells};
    });
    const view = KEYS.find(key => NORMAL[key] === plane.axis);
    section = {...plane, view, ...difference(sliceA, sliceB)};
  }
  return {
    kind: 'pair', grid, indexA, indexB, nameA: first.name, nameB: second.name,
    occupiedA: a.occupied, occupiedB: b.occupied, countA, countB,
    known, verified: known.every(view => view.checks.every(check => check.exact)), target, section,
  };
}

function renderDifference(doc, key, data, label) {
  const {w, h, bits} = data;
  const [width, height] = viewSize(doc, key);
  const transform = key === 'front' ? `translate(${w},${h}) scale(-1,-1)` : key === 'top' ? `translate(${w},0) scale(-1,1)` : `translate(0,${h}) scale(1,-1)`;
  const paths = ['', '', '', ''];
  for (let y = 0; y < h; y++) {
    for (let start = 0; start < w;) {
      const code = bits[y * w + start];
      let end = start + 1;
      while (end < w && bits[y * w + end] === code) end++;
      if (code) paths[code] += `M${start},${y}h${end - start}v1H${start}Z`;
      start = end;
    }
  }
  const layers = COLORS.map((color, index) => `<path fill="${color}" d="${paths[index + 1]}"/>`).join('');
  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${label}"><g transform="scale(${width / w},${height / h})"><g transform="${transform}">${layers}</g></g></svg>`;
}

function renderPlot(doc, key, data, heading, note, scale, unit) {
  const areaPerCell = viewSize(doc, key).reduce((area, length) => area * length * scale, 1) / (data.w * data.h);
  return `<figure class="complete-candidate-comparison-plot">
    <figcaption><strong>${heading}</strong><span>${note}</span></figcaption>
    ${renderDifference(doc, key, data, heading)}
    <p>仅 A ${data.onlyA} 格 · 仅 B ${data.onlyB} 格 · 共 ${data.common} 格${data.changed ? ` · 差异面积约 ${number(data.changed * areaPerCell)} ${unit}²` : ''}</p>
  </figure>`;
}

function renderKnownCheck(view) {
  const describe = (side, {missed, extra, exact}) => `${side} ${exact ? '一致' : `缺 ${missed} 格、额外 ${extra} 格`}`;
  return `<li><strong>${VIEW_NAMES[view.key]}</strong><span>${view.checks.map((check, i) => describe(i === 0 ? 'A' : 'B', check)).join(' · ')}</span></li>`;
}

function edgeLocation(edge, scale, unit) {
  return Object.entries(edge).map(([axis, coordinate]) => `${axis.toUpperCase()} ≈ ${number(coordinate * scale)} ${unit}`).join('，');
}

function renderDetail(view, scale, unit) {
  const {details, edgeA, edgeB} = view;
  if (!edgeA && !edgeB && !details.hidden) return '';
  const examples = [[edgeA, 'A'], [edgeB, 'B']].filter(([edge]) => edge).map(([edge, side]) => `在 ${edgeLocation(edge, scale, unit)} 附近查看 ${side} 的内部实线台阶`).join('。');
  const evidence = details.onlyA || details.onlyB
    ? `题面实线中 ${details.onlyA} 段贴合 A 特有的网格台阶，${details.onlyB} 段贴合 B 特有的网格台阶。` : '';
  const hidden = details.hidden ? `题面有 ${details.hidden} 条虚线，可结合剖视或原模型核对遮挡关系。` : '';
  const limited = details.limited ? `实线对照已检查前 ${MAX_DETAIL_SEGMENTS} 段。` : '';
  return `<li><strong>${VIEW_NAMES[view.key]}</strong><span>${examples ? `${examples}。` : ''}${evidence}${hidden}${limited}</span></li>`;
}

export function renderCandidateComparison(doc, inferred, indexA = 0, indexB = 1, {metric = false} = {}) {
  const analysis = analyzeCandidatePair(doc, inferred, indexA, indexB);
  if (!analysis) return '';
  if (analysis.kind === 'single') {
    const reason = analysis.compatible ? '本次生成了一个回投相容的候选。补充剖视或内部棱线可进一步确认结构。' : '当前候选的已知轮廓有冲突，请先检查两图的尺寸、位置和轮廓。';
    return `<section class="complete-candidate-comparison" aria-label="候选差异"><h3>候选差异</h3><p>${reason}</p></section>`;
  }
  const {grid, target, section, known, verified} = analysis;
  const scale = metric ? 10 : 1;
  const unit = metric ? 'mm' : '模型单位';
  const options = (selected, other) => inferred.candidates.map((candidate, i) => `<option value="${i}"${i === selected ? ' selected' : ''}${i === other ? ' disabled' : ''}>${escape(candidate.name)}</option>`).join('');
  const targetName = VIEW_NAMES[doc.target];
  const sectionText = section ? `${AXIS_LABELS[section.axis]} ≈ ${number(section.position * scale)} ${unit}，平行于${VIEW_NAMES[section.view]}` : '';
  const details = known.map(view=>renderDetail(view, scale, unit)).join('');
  const cellVolume = AXES.reduce((volume, axis) => volume * doc.size[axis] * scale / grid[axis], 1);
  const howTo = !verified
    ? '先处理两图回投中的缺格或多出格，再使用差异图判断结构。'
    : target.changed ? `优先核对${targetName}的橙、蓝区域。补量这些位置的占据范围，就能区分这两个方案。`
      : section ? `两种方案在${targetName}的轮廓相同。可在建议位置补一幅剖视，核对橙、蓝区域是否有实体。`
        : '两个方案的网格占据一致。可用更细的网格采样，或补充棱线与尺寸确认细节。';
  return `<section class="complete-candidate-comparison" aria-label="候选差异">
    <h3>候选差异</h3>
    <div class="complete-candidate-comparison-controls">
      <label>方案 A <select data-candidate-compare-side="a">${options(analysis.indexA, analysis.indexB)}</select></label>
      <label>方案 B <select data-candidate-compare-side="b">${options(analysis.indexB, analysis.indexA)}</select></label>
    </div>
    <p><strong>${verified ? '两幅已知轮廓均通过网格回投' : '两幅已知轮廓的回投需核对'}</strong> · 当前精度 ${grid.x} × ${grid.y} × ${grid.z} 格</p>
    <ul class="complete-candidate-comparison-checks">${known.map(renderKnownCheck).join('')}</ul>
    <p>${howTo}</p>
    <div class="complete-candidate-comparison-legend"><span>橙色 · 仅 A</span><span>蓝色 · 仅 B</span><span>灰色 · 共有</span></div>
    <div class="complete-candidate-comparison-plots">
      ${renderPlot(doc, doc.target, target, `${targetName}轮廓叠加`, target.changed ? '橙色和蓝色标出有无实体投影的差异。' : '两种轮廓在当前采样精度下重合。', scale, unit)}
      ${section ? renderPlot(doc, section.view, section, '建议剖切位置', sectionText, scale, unit) : ''}
    </div>
    <p>网格体积 A 约 ${number(analysis.occupiedA * cellVolume)} ${unit}³ · B 约 ${number(analysis.occupiedB * cellVolume)} ${unit}³。两者实体差异 ${analysis.countA + analysis.countB} 格。</p>
    ${details ? `<details class="complete-candidate-comparison-evidence"><summary>看已知视图里的棱线线索</summary><ul>${details}</ul></details>` : ''}
    <p class="complete-candidate-note">这里核对的是格点采样后的轮廓和实体。内部棱线、虚线与曲面细节还需结合视图、剖视或原模型核对。</p>
  </section>`;
}
