import {
  KEYS, VIEW_AXES, VIEW_NAMES, contourRegions, copy, entityPoints, entitySignature,
  extentCheck, extractImageMask, maskToEntities, newCompletion, sanitizeEntity, segmentsOf, validateCompletion, viewSize,
} from './completion-core.js?v=20261130-learning-v22';
import {boardLayout, boardScreenScale, fromBoard, hitView, maskOverlaySVG, renderCompletionBoard, toBoard} from './completion-board.js?v=20261130-learning-v22';
import {featureGeometry, nearestFeature} from './completion-snap.js?v=20261130-learning-v22';
import {mountDrawingFocus} from './completion-focus.js?v=20261130-learning-v22';
import {compareEditedSolid, editableCandidate, frameMask, modelViewEntities} from './completion-model.js?v=20261130-learning-v22';
import {buildProject, validateProject} from './builder-core.js';
import {mountBuilder} from './builder.js?v=20261202-v29';
import {getProjectionData, ModelViewer, projectionSVG} from './engine.js?v=20261130-learning-v21-r2';
import {
  alignmentAdjustment, alignmentRule, correlatePoint, outlineAlignments, reconstructThreeViews,
  reconstructionDraftKey, reconstructionHole, reconstructionLineEvidence, reconstructionSourceKey, restoreReconstructionDrafts, RECONSTRUCTION_DRAFT_LIMIT,
} from './workshop-reconstruction-core.js?v=20261202-v29';
import {mountCandidateComparison} from './workshop-reconstruction-compare.js?v=20261130-learning-v22';
import {mountSheetCrops, normalizeDrawingImage} from './workshop-reconstruction-import.js?v=20261130-learning-v22';

const DRAFT = 'view-lab-three-view-reconstruction-v1';
const CANDIDATE_DRAFTS = DRAFT + '-candidates';
const LINE_TITLES = {solid:'内部实线',hidden:'不可见虚线',center:'中心线'};
const EVIDENCE_TITLES = {
  axis:'需结合孔轴或对称轴确认', pending:'待与候选立体回投对照', matched:'找到同线型回投',
  style:'位置附近有投影，线型不同', partial:'部分对应，需复核', missing:'候选无对应棱线',
};
const AXIS_NAMES = {x: '长 X', y: '宽 Y', z: '高 Z'};
const TOOLS = {
  point: '核对点位', select: '选择图线', line: '直线', rect: '矩形',
  polygon: '折线轮廓', circle: '圆', ellipse: '椭圆',
};
const HELP = {
  point: '点一幅图，再点另一幅图的对应点。也可输入第三个坐标，观察三面投影。',
  select: '点击一条图线，或从下方列表选中元素后删除。',
  line: '拖出一段直线，或者依次点击两个端点。首尾相接的小线段可以组成轮廓。',
  rect: '拖出矩形，或者依次点击对角的两个顶点。',
  polygon: '依次点击顶点，选“闭合轮廓”结束。',
  circle: '先选圆心，再选圆上一点。也可以从圆心拖到圆边。',
  ellipse: '选择椭圆外框的两个对角点，或拖出外框。',
};
const short = n => Number(n.toFixed(3));
const signed = n => `${n < 0 ? '−' : '+'}${short(Math.abs(n))}`;
const holeCheckText = check => `${VIEW_NAMES[check.view]} · Ø${short(check.diameter)}${check.kind==='blind'?` 深 ${short(check.depth)}`:''} · ${check.kind==='blind'?'孔口、通道、孔底通过网格核对':'孔口和贯通范围通过网格核对'}`;
const option = (value, label) => `<option value="${value}">${label}</option>`;
const viewOptions = KEYS.map(k => option(k, VIEW_NAMES[k])).join('');
const cleanEntity = (type, points, role = 'outline', style = 'solid') => sanitizeEntity({
  id: crypto.randomUUID?.() || 'line-' + Math.random().toString(36).slice(2),
  type, points, role, style,
});

function exampleDoc(kind = 'step') {
  const doc = newCompletion();
  doc.title = '三视图立体重建';
  if (kind === 'empty') return doc;
  doc.size = {x: 6, y: 4, z: kind === 'hole' ? 3 : 6};
  for (const key of KEYS) doc.views[key].entities = [cleanEntity('rect', [[0, 0], viewSize(doc, key)])];
  if (kind === 'step') {
    doc.views.front.entities = [cleanEntity('polygon', [[0, 0], [6, 0], [6, 3], [3, 3], [3, 6], [0, 6]])];
  }
  if (kind === 'hole') doc.views.top.entities.push(cleanEntity('circle', [[3, 2], [4, 2]], 'hole'));
  return doc;
}

function draftingGuides(doc, axes) {
  const {origins: o, scale} = boardLayout(doc);
  const plot = (key, p) => toBoard(doc, key, p);
  const line = (a, b, color) => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${color}" stroke-width="1.4" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/>`;
  let svg = '';
  if (axes.x !== undefined) svg += line(plot('front', [axes.x, doc.size.z]), plot('top', [axes.x, doc.size.y]), '#a95a2e');
  if (axes.z !== undefined) svg += line(plot('front', [doc.size.x, axes.z]), plot('left', [doc.size.y, axes.z]), '#51804c');
  if (axes.y !== undefined) {
    const miter = [o.left[0] + axes.y * scale, o.top[1] + axes.y * scale];
    svg += line(plot('top', [doc.size.x, axes.y]), miter, '#3f768f');
    svg += line(miter, plot('left', [axes.y, doc.size.z]), '#3f768f');
    svg += `<circle cx="${miter[0]}" cy="${miter[1]}" r="4" fill="#3f768f"/>`;
  }
  const edge = Math.min(260, doc.size.y * scale + 18);
  svg += line([o.left[0], o.top[1]], [o.left[0] + edge, o.top[1] + edge], '#809fac');
  svg += `<text x="${o.left[0] + edge + 5}" y="${o.top[1] + edge + 1}" fill="#4c697c" font-size="13">45°</text>`;
  svg += '<text x="60" y="321" fill="#527a72" font-size="13">OX 轴</text>';
  return svg;
}

function correctionArrow(actual, expected, delta) {
  const [x, y] = actual, [ex, ey] = expected;
  const dx = ex - x, dy = ey - y;
  const length = Math.hypot(dx, dy);
  const line = length >= 1 ? `<line x1="${x}" y1="${y}" x2="${ex}" y2="${ey}" stroke="#b54b3b" stroke-width="2.25" vector-effect="non-scaling-stroke"/>` : '';
  const head = length >= 6 ? (() => {
    const ux = dx / length, uy = dy / length;
    return `<path d="M${ex-ux*8-uy*4} ${ey-uy*8+ux*4}L${ex} ${ey}L${ex-ux*8+uy*4} ${ey-uy*8-ux*4}" fill="none" stroke="#b54b3b" stroke-width="2" vector-effect="non-scaling-stroke"/>`;
  })() : '';
  return `${line}${head}<circle cx="${x}" cy="${y}" r="6" fill="#fff" stroke="#b54b3b" stroke-width="2.2" vector-effect="non-scaling-stroke"/><text x="${x + 9}" y="${y - 12}" fill="#90392f" stroke="#fff" stroke-width="2.7" paint-order="stroke" font-size="13">${signed(delta)}</text>`;
}

function markerSvg(doc, picked, pickedOther, depth) {
  if (!picked) return '';
  const {coordinates: c, points, difference} = correlatePoint(picked, pickedOther, depth);
  const plot = (key, p) => toBoard(doc, key, p);
  let svg = '<g pointer-events="none" aria-hidden="true">' + draftingGuides(doc, c);
  const label = {front: 'p′', top: 'p', left: 'p″'};
  for (const key of KEYS) {
    if (points[key].includes(null)) continue;
    const [x, y] = plot(key, points[key]);
    svg += `<circle cx="${x}" cy="${y}" r="6" fill="#fff" stroke="#b35b25" stroke-width="2"/><text x="${x+9}" y="${y-9}" fill="#94481f" font-size="15">${label[key]}</text>`;
  }
  if (pickedOther) {
    const actual = plot(pickedOther.view, pickedOther.point);
    if (Math.abs(difference.value) >= .001) svg += correctionArrow(actual, plot(pickedOther.view, points[pickedOther.view]), difference.value);
    else {
      const [x, y] = actual;
      svg += `<path d="M${x-4} ${y-4}l8 8m-8 0l8 -8" stroke="#356caa" stroke-width="2" fill="none"/>`;
    }
  }
  return svg + '</g>';
}

function checkOverlay(doc, extents, results, diagnoses, selectedAxis) {
  let svg = '<g pointer-events="none" aria-hidden="true">';
  for (const check of results?.checks || []) {
    if (check.missed) svg += maskOverlaySVG(doc, check.key, check.lost, '#c65f52', .38);
  }
  for (const {axis,bands} of results?.conflicts || []) {
    if (selectedAxis && axis!==selectedAxis) continue;
    for (const {from,to,present,missing} of bands) for (const key of [present,missing]) {
      const index = VIEW_AXES[key].indexOf(axis);
      const start = [0,0], end = viewSize(doc,key);
      start[index] = from;
      end[index] = to;
      const [a,b] = [start,end].map(point=>toBoard(doc,key,point));
      const stroke = key===present ? '#b54b3b' : '#386d9b';
      svg += `<rect x="${Math.min(a[0],b[0])}" y="${Math.min(a[1],b[1])}" width="${Math.abs(a[0]-b[0])}" height="${Math.abs(a[1]-b[1])}" fill="${stroke}" fill-opacity=".15" stroke="${stroke}" stroke-width="1.25" vector-effect="non-scaling-stroke"/>`;
    }
  }
  const invalid = new Set(extents.filter(rule => !rule.ok).flatMap(rule => [rule.a, rule.b]));
  for (const key of invalid) {
    const a = toBoard(doc, key, [0, 0]), b = toBoard(doc, key, viewSize(doc, key));
    const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]);
    const w = Math.abs(a[0] - b[0]), h = Math.abs(a[1] - b[1]);
    svg += `<rect x="${x-16}" y="${y-16}" width="${w+32}" height="${h+32}" rx="7" fill="none" stroke="#ae4b40" stroke-width="1.6" stroke-dasharray="6 4"/>`;
  }
  const marked = diagnoses.filter(rule => !rule.ok && (!selectedAxis || selectedAxis === rule.axis));
  const first = marked[0];
  if (first) {
    const [edge] = first.edges.filter(item => item.adjustment);
    svg += draftingGuides(doc, {[first.axis]: edge.reference[VIEW_AXES[first.a].indexOf(first.axis)]});
  }
  for (const rule of marked) for (const edge of rule.edges) {
    if (!edge.adjustment) continue;
    const [rx, ry] = toBoard(doc, rule.a, edge.reference);
    const target = toBoard(doc, rule.b, edge.expected);
    svg += `<circle cx="${rx}" cy="${ry}" r="5" fill="#fff" stroke="#3f768f" stroke-width="2" vector-effect="non-scaling-stroke"/>`;
    svg += `<circle cx="${target[0]}" cy="${target[1]}" r="4" fill="#fff" stroke="#3f768f" stroke-width="1.8" vector-effect="non-scaling-stroke"/>`;
    svg += correctionArrow(toBoard(doc, rule.b, edge.actual), target, edge.delta);
  }
  return svg + '</g>';
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('无法读取这张图，请选择 PNG、JPG 或 WebP 文件。'));
    image.src = src;
  });
}

function contourOnNewFrame(contour, oldSize, newSize) {
  if (!contour || oldSize.every((value, i) => value === newSize[i])) return contour;
  const {w, h, bits} = contour.mask;
  return {
    ...contour,
    mask: {
      w, h, bits: Array.from({length: w * h}, (_, i) => {
        const x = Math.floor((i % w + .5) * newSize[0] / oldSize[0]);
        const y = Math.floor((Math.floor(i / w) + .5) * newSize[1] / oldSize[1]);
        return x < w && y < h ? bits[y * w + x] : 0;
      }),
    },
  };
}

async function extractDrawing(data, threshold, filled) {
  const image = await loadImageElement(data);
  const factor = Math.min(1, 256 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  const w = canvas.width = Math.max(1, Math.round(image.width * factor));
  const h = canvas.height = Math.max(1, Math.round(image.height * factor));
  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  ctx.drawImage(image, 0, 0, w, h);
  return extractImageMask(ctx.getImageData(0, 0, w, h).data, w, h, threshold, filled);
}

export function mountWorkshopReconstruction(container, context) {
  let doc = exampleDoc();
  let restored = context.getState?.('reconstruction') || {};
  try {
    const draft = restored.doc || (!context.getProjectId?.() && JSON.parse(localStorage.getItem(DRAFT)));
    if (draft) doc = validateCompletion(draft);
  } catch { restored = {}; }
  let active = KEYS.includes(restored.active) ? restored.active : 'front';
  let tool = Object.hasOwn(TOOLS, restored.tool) ? restored.tool : 'point';
  let sketch = [];
  let preview = null;
  let gesture = null;
  let hoverFeature = null;
  let boardFocus = null;
  let paintFrame = 0;
  const featureCache = new Map();
  let selected = '';
  let picked = null;
  let pickedOther = null;
  let depth = null;
  let extents = [];
  let diagnoses = [];
  let diagnosticAxis = null;
  let result = null;
  let models = [];
  let activeCandidate = -1;
  let viewer = null;
  let disposeComparison = null;
  let disposeEditor = null;
  let worker = null;
  let request = 0;
  let pendingSolve = null;
  let imageView = null;
  const undo = [];
  const redo = [];
  let candidateDrafts = restoreReconstructionDrafts(restored.candidateDrafts,validateProject);
  if (!restored.doc && !context.getProjectId?.()) {
    try { candidateDrafts = restoreReconstructionDrafts(JSON.parse(localStorage.getItem(CANDIDATE_DRAFTS)),validateProject); }
    catch { /* The drawing can still be used without local draft access. */ }
  }
  let hole=reconstructionHole(restored.hole,doc.size);
  let drawingKey = reconstructionSourceKey(doc,hole);
  let lineEvidence = null;
  let selectedLine = '';
  let editingDraft = null;
  const abort = new AbortController();
  const $ = selector => container.querySelector(selector);
  const listen = (el, event, fn) => el.addEventListener(event, fn, {signal: abort.signal});
  const notify = message => context.toast?.(message);
  const field = (name, label, value) => `<label>${label} <input data-recon-field="${name}" type="number" min=".5" max="30" step=".1" value="${value}"></label>`;
  const imageField = (name, label, value, min, max, step) => `<label>${label} <input data-recon-image="${name}" type="number" min="${min}" max="${max}" step="${step}" value="${value}"></label>`;
  container.innerHTML = `<div class="wk-reconstruct">
    <section class="wk-panel" aria-labelledby="wk-recon-title">
      <div class="wk-recon-header">
        <div><h2 id="wk-recon-title">三视图校核与立体重建</h2><p class="wk-note">在同一张第一角投影画板上描三幅图，检查对应关系，再从相容的轮廓生成候选立体。</p></div>
        <div class="wk-recon-actions">
          <label>示例 <select data-recon-role="example">${option('step', '阶梯形体')}${option('hole', '带贯通孔的块体')}${option('box', '同轮廓多解')}${option('empty', '空白画板')}</select></label>
          <button data-recon-do="example">载入</button><button data-recon-do="source">载入当前模型三视图</button>
        </div>
      </div>
      <div class="wk-recon-fields" data-recon-role="sizes" aria-label="统一模型基准与图幅"></div>
    </section>
    <section class="wk-panel" aria-label="三视图画板">
      <div class="wk-recon-tools">
        <label>视图 <select data-recon-role="view">${viewOptions}</select></label>
        ${Object.entries(TOOLS).map(([id, name]) => `<button data-recon-tool="${id}" aria-pressed="false">${name}</button>`).join('')}
        <button data-recon-do="undo" disabled>撤销</button><button data-recon-do="redo" disabled>重做</button>
        <button data-recon-do="focus">单幅全屏编辑</button>
        <label><input type="checkbox" data-recon-role="features" checked>特征点吸附</label>
      </div>
      <p class="wk-note" data-recon-role="help"></p>
      <div class="wk-recon-workarea">
        <div>
          <div class="wk-recon-board-shell"><div class="wk-recon-board-width" data-recon-role="board"></div></div>
          <p class="wk-recon-guide" data-recon-role="point-status" aria-live="polite">主视在 OX 上方，俯视在下方。点选对应点可查看长对正、高平齐、宽相等。</p>
        </div>
        <div class="wk-recon-side">
          <div data-recon-role="point-controls" hidden>
            <h3>点位联动</h3>
            <label>补充 <span data-recon-role="axis"></span><input type="range" data-recon-role="depth" min="0" step=".05"></label>
            <label>精确坐标 <input type="number" data-recon-role="depth-number" min="0" step=".001"></label>
            <button data-recon-do="point-clear">清除标记</button>
          </div>
          <div>
            <h3>绘图选项</h3>
            <div class="wk-recon-fields">
              <label>用途 <select data-recon-role="region">${option('outline', '外轮廓')}${option('hole', '贯通孔 / 空区')}${option('detail', '内部细节')}</select></label>
              <label>线型 <select data-recon-role="style">${option('solid', '可见实线')}${option('hidden', '不可见虚线')}${option('center', '中心线')}${option('construction', '辅助线')}</select></label>
              <label>吸附 <select data-recon-role="snap">${option('.5', '0.5')}${option('.25', '0.25')}${option('.1', '0.1')}${option('0', '关闭')}</select></label>
            </div>
            <div class="wk-recon-actions"><button data-recon-do="finish" disabled>闭合轮廓</button><button data-recon-do="cancel" disabled>取消当前笔</button></div>
          </div>
          <details>
            <summary>输入坐标与编辑图线</summary>
            <p class="wk-note">每行一对坐标，用逗号分开。矩形和椭圆取对角点，圆取圆心和半径点。</p>
            <textarea data-recon-role="coordinates" aria-label="绘图坐标" placeholder="0,0&#10;4,3"></textarea>
            <div class="wk-recon-actions"><button data-recon-do="coordinates">按坐标绘图</button></div>
            <div class="wk-recon-fields"><label>图线 <select data-recon-role="entities" aria-label="选择当前视图的图线"></select></label></div>
            <div class="wk-recon-actions"><button data-recon-do="remove" disabled>删除所选</button><button data-recon-do="clear">清空本图</button></div>
          </details>
          <details>
            <summary>上传底图与校准比例</summary>
            <p class="wk-note">支持单独上传当前视图，也能从整张照片拆出三幅图。导入后可描图或提取闭合外轮廓。</p>
            <div class="wk-recon-actions"><button data-recon-do="upload">上传当前视图</button><button data-recon-do="upload-sheet">上传整张三视图</button></div>
            <input type="file" data-recon-role="file" accept="image/png,image/jpeg,image/webp" hidden>
            <input type="file" data-recon-role="sheet-file" accept="image/png,image/jpeg,image/webp" hidden>
            <div data-recon-role="image"></div>
          </details>
        </div>
      </div>
    </section>
    <section class="wk-panel wk-recon-crop" data-recon-role="crop" aria-label="从照片裁切并校准三视图" hidden></section>
    <section class="wk-panel wk-recon-results" aria-labelledby="wk-recon-results">
      <div>
        <h3 id="wk-recon-results">轮廓与内部图线校核</h3><p class="wk-note">用闭合外轮廓和明确标出的贯通空区推导。内部实线、虚线和中心线单独核对。</p>
        <div class="wk-recon-actions">
          <label>精度 <select data-recon-role="precision">${option('12', '快速 12 格')}${option('20', '标准 20 格')}${option('32', '精细 32 格')}</select></label>
          <button data-recon-do="check">检查三视图</button><button data-recon-do="generate" class="primary">生成候选立体</button>
        </div>
      </div>
      <details class="wk-recon-extra" ${hole?'open':''}>
        <summary>补充已知孔条件</summary><p class="wk-note">在正对孔轴的投影视图输入孔口坐标、直径和深度。通孔的圆口可标为贯通空区。盲孔口用内部图线表示，孔底应留在同一段材料内。</p>
        <div class="wk-recon-hole">
          <label>孔口所在图<select data-recon-hole="view">${viewOptions}</select></label>
          <label>开孔方向<select data-recon-hole="side"><option value="near">轴坐标小端</option><option value="far">轴坐标大端</option></select></label>
          <label>孔型<select data-recon-hole="kind"><option value="blind">盲孔</option><option value="through">通孔</option></select></label>
          ${[['u','圆心横向'],['v','圆心纵向'],['diameter','直径'],['depth','盲孔深度']].map(([key,title])=>`<label>${title}<input type="number" min="0" step="any" data-recon-hole="${key}" inputmode="decimal"></label>`).join('')}
        </div><div class="wk-recon-actions"><button type="button" data-recon-do="use-hole">应用孔条件</button><button type="button" data-recon-do="clear-hole">清除孔条件</button></div>
        <p class="wk-note" data-recon-role="hole-note" aria-live="polite"></p>
      </details>
      <div data-recon-role="status" role="status" aria-live="polite">等待检查。</div>
      <div data-recon-role="rules" class="wk-recon-rule-list"></div>
      <div data-recon-role="cards" class="wk-recon-cards"></div>
      <div data-recon-role="preview" class="wk-recon-preview" hidden></div>
      <div data-recon-role="comparison" class="wk-recon-compare" hidden></div>
      <div data-recon-role="candidate-actions" class="wk-recon-actions" hidden>
        <button data-recon-do="compare" aria-pressed="false" hidden>并排比较候选差异</button>
        <button data-recon-do="edit">割补此立体</button><button data-recon-do="adopt">设为工坊当前模型</button>
        <button data-recon-do="handoff">在建模工具打开</button>
      </div>
      <details class="wk-recon-extra" data-recon-role="line-evidence" hidden>
        <summary>内部图线证据</summary>
        <p class="wk-note" data-recon-role="line-summary"></p>
        <div data-recon-role="line-list" class="wk-recon-check-list"></div>
      </details>
      <section class="wk-recon-extra" data-recon-role="drafts" hidden>
        <h4>已保存的候选割补</h4>
        <div data-recon-role="draft-list" class="wk-recon-check-list"></div>
      </section>
      <div class="wk-recon-edit" data-recon-role="editor" hidden></div>
    </section>
  </div>`;
  const role = name => $(`[data-recon-role="${name}"]`);
  const action = name => $(`[data-recon-do="${name}"]`);
  const board = role('board');
  for (const name of ['precision', 'region', 'snap', 'style']) {
    const input = role(name);
    if ([...input.options].some(option => option.value === restored[name])) input.value = restored[name];
    else if (name === 'precision') input.value = '20';
  }
  role('features').checked = restored.features !== false;
  const sheetPicker = mountSheetCrops(role('crop'), {
    toast: notify,
    onApply: images => {
      const size = {...doc.size};
      for (const key of KEYS) {
        const [u, v] = VIEW_AXES[key];
        size[u] = Math.max(size[u], images[key].u + images[key].w);
        size[v] = Math.max(size[v], images[key].v + images[key].h);
      }
      if (Object.values(size).some(value => value > 30.000001)) {
        throw new Error('校准后的底图超出画板范围。请用同一种较大的单位输入已知距离，把共同尺寸控制在 30 单位内。');
      }
      for (const key of Object.keys(size)) size[key] = Math.min(30, Math.ceil(size[key] * 1000) / 1000);
      const views = Object.fromEntries(KEYS.map(key => [key, {...doc.views[key], image:images[key], modelContour:null}]));
      revise({...doc, size, views});
      notify('三幅校准底图已导入。可按需调整放置位置，再描图或提取轮廓。');
      board.scrollIntoView({behavior: 'smooth', block: 'nearest'});
    },
  });

  function renderSizes() {
    role('sizes').innerHTML = Object.entries(AXIS_NAMES).map(([axis, name]) => field(axis, name, doc.size[axis])).join('') +
      '<button data-recon-do="sizes">应用共同尺寸</button>';
  }

  function holeMarker(){
    if(!hole)return '';
    const cut=result?.cut;
    const conflict=cut?.tooFine||cut?.bottomUnconfirmed||cut?.openingUnconfirmed||cut?.outlineMismatch||cut?.blindMarkedThrough;
    const circle=({u,v,diameter},color,dash,label)=>{
      const [x,y]=toBoard(doc,hole.view,[u,v]);
      const [edge]=toBoard(doc,hole.view,[u+diameter/2,v]);
      return `<circle cx="${x}" cy="${y}" r="${Math.abs(edge-x)}" fill="none" stroke="${color}" stroke-width="2.4" stroke-dasharray="${dash}" vector-effect="non-scaling-stroke" pointer-events="none" aria-label="${label}"/>`;
    };
    const source=cut?.outlineMismatch;
    return `<g data-recon-hole-marker="${conflict?'conflict':'input'}">${source?circle(source,'#245493','none','题图给定的孔口'):''}${
      circle(hole,conflict?'#b3382e':'#784365','5 3',conflict?'需核对的孔口位置':'已输入的孔口位置')}</g>`;
  }
  function renderHole(){
    const state=hole??{view:'front',side:'near',kind:'blind',u:'',v:'',diameter:'',depth:''};
    for(const [key,value] of Object.entries(state))$(`[data-recon-hole="${key}"]`).value=value??'';
    updateHoleFields();
    role('hole-note').textContent=hole?`${VIEW_NAMES[hole.view]} · ${hole.kind==='blind'?'盲孔深 '+hole.depth:'通孔'} · Ø${hole.diameter}。紫色虚圈显示孔口位置。`:'可用题图给定的数字约束候选。';
  }
  function setHole(value){
    hole=value;
    drawingKey=reconstructionSourceKey(doc,hole);
    clearSolve();renderHole();renderBoard();renderDrafts();save();
  }
  function renderBoard() {
    const base = renderCompletionBoard({...doc, target: null}, {
      active, snap: Number(role('snap').value) || .5, singleView:boardFocus?.isOpen()?active:null,
      selected, preview, feature:hoverFeature, guides: false, fill: false,
    });
    const evidence = lineEvidence?.rows.find(item=>item.key===selectedLine);
    const points = evidence?.points.map(p=>toBoard(doc,evidence.view,p).join(',')).join(' ');
    const line = points?`<polyline data-recon-highlighted-line points="${points}" fill="none" stroke="#bf591f" stroke-width="4" opacity=".75" stroke-linejoin="round" vector-effect="non-scaling-stroke" pointer-events="none"/>`:'';
    board.innerHTML = base.replace('</svg>', checkOverlay(doc, extents, result, diagnoses, diagnosticAxis) + markerSvg(doc, picked, pickedOther, depth) + holeMarker() + line + '</svg>');
    boardFocus?.fit();
  }

  function scheduleBoard() {
    if (paintFrame || abort.signal.aborted) return;
    paintFrame = requestAnimationFrame(() => { paintFrame = 0; renderBoard(); });
  }

  function renderPointStatus() {
    role('point-controls').hidden = !picked;
    const feedback = role('point-status');
    if (!picked) {
      feedback.textContent = '主视在 OX 上方，俯视在下方。点选对应点可查看长对正、高平齐、宽相等。';
      return;
    }
    const {coordinates, difference, unknown} = correlatePoint(picked, pickedOther, depth);
    role('axis').textContent = AXIS_NAMES[unknown];
    role('depth').max = doc.size[unknown];
    role('depth').value = coordinates[unknown] ?? 0;
    role('depth-number').max = doc.size[unknown];
    role('depth-number').value = coordinates[unknown] ?? '';
    const list = Object.entries(AXIS_NAMES).map(([axis, name]) => name + ' ' + (coordinates[axis] === undefined ? '待定' : short(coordinates[axis]))).join(' · ');
    if (difference) {
      const {axis, value} = difference;
      const rule = alignmentRule(axis);
      const suggested = alignmentAdjustment(pickedOther.view, axis, value);
      feedback.textContent = list + '。' + (Math.abs(value) < .001 ? `${rule.label}，两个选点的共享坐标一致。` : `${rule.label}校核。以${VIEW_NAMES[picked.view]}第一个点为基准，${VIEW_NAMES[pickedOther.view]}的${AXIS_NAMES[axis]}偏差 ${signed(value)}。若这两个点相对应，将红圈所标的第二点向${suggested.direction}移 ${short(suggested.amount)} 单位，到达橙圈位置。`);
    } else {
      feedback.textContent = list + '。' + (coordinates[unknown] === undefined ? '虚线标出候选位置，选取第二个投影或补充待定坐标。' : '橙色圆点标出同一空间点的三个投影。');
    }
  }

  function renderImageOptions() {
    const image = doc.views[active].image;
    role('image').innerHTML = image ? `<div class="wk-recon-fields">
      ${imageField('u', '横向偏移', image.u, -30, 30, .05)}
      ${imageField('v', '纵向偏移', image.v, -30, 30, .05)}
      ${imageField('w', '底图宽', image.w, .01, 60, .05)}
      ${imageField('h', '底图高', image.h, .01, 60, .05)}
      ${imageField('opacity', '透明度', image.opacity, 0, 1, .05)}
      ${imageField('threshold', '提取阈值', 175, 30, 245, 1)}
      <label><input type="checkbox" data-recon-image="filled">导入的是实心剪影</label>
    </div><div class="wk-recon-actions"><button data-recon-do="place">应用校准</button>
      <button data-recon-do="extract">${image.useMask ? '重新提取轮廓' : '提取封闭轮廓'}</button>
      ${image.useMask ? '<button data-recon-do="disable-mask">仅作描图底稿</button>' : ''}
      <button data-recon-do="remove-image">移除底图</button></div>` : '';
  }

  function renderToolbar() {
    role('view').value = active;
    role('help').textContent = HELP[tool];
    for (const button of container.querySelectorAll('[data-recon-tool]')) {
      button.setAttribute('aria-pressed', String(button.dataset.reconTool === tool));
    }
    action('undo').disabled = !undo.length;
    action('redo').disabled = !redo.length;
    action('finish').disabled = tool !== 'polygon' || sketch.length < 3;
    action('cancel').disabled = !sketch.length && !gesture;
    action('remove').disabled = !selected;
    const list = role('entities');
    list.replaceChildren(new Option('请选择', ''));
    for (const [i, entity] of doc.views[active].entities.entries()) {
      list.add(new Option(`${i + 1} · ${TOOLS[entity.type] || '图线'}`, entity.id));
    }
    list.value = selected;
    boardFocus?.sync();
  }

  function renderAll({images = false} = {}) {
    renderToolbar();
    renderBoard();
    renderPointStatus();
    if (images) renderImageOptions();
  }

  function disposeCandidates() {
    closeComparison();
    closeEditor();
    viewer?.dispose();
    viewer = null;
    role('preview').replaceChildren();
    role('preview').hidden = true;
    role('candidate-actions').hidden = true;
    role('cards').replaceChildren();
    models.forEach(model => model.geometry.dispose());
    models = [];
    activeCandidate = -1;
  }

  function save() {
    const choices = Object.fromEntries(['precision', 'region', 'snap', 'style'].map(key => [key, role(key).value]));
    if (context.saveState?.('reconstruction', {doc, active, tool, hole, candidateDrafts, features:role('features').checked, ...choices})) return;
    if (context.getProjectId?.()) return;
    try {
      localStorage.setItem(DRAFT, JSON.stringify(doc));
      if (candidateDrafts.length) localStorage.setItem(CANDIDATE_DRAFTS, JSON.stringify(candidateDrafts));
      else localStorage.removeItem(CANDIDATE_DRAFTS);
    }
    catch { notify('当前底图过大，浏览器没有足够空间保存草稿。'); }
  }

  function clearSolve() {
    request++;
    pendingSolve = null;
    action('check').disabled = false;
    action('generate').disabled = false;
    extents = [];
    diagnoses = [];
    diagnosticAxis = null;
    result = null;
    selectedLine = '';
    disposeCandidates();
    role('rules').replaceChildren();
    renderLineEvidence();
    role('status').textContent = '画板已更新，可以重新检查。';
  }

  function clearSketch() {
    sketch = [];
    gesture = null;
    preview = null;
    hoverFeature = null;
  }

  function revise(next, previous = true) {
    if (previous) {
      undo.push(doc);
      if (undo.length > 20) undo.shift();
      redo.length = 0;
    }
    doc = next;
    hole=reconstructionHole(hole,doc.size);
    drawingKey = reconstructionSourceKey(doc,hole);
    selected = '';
    picked = pickedOther = depth = null;
    clearSketch();
    clearSolve();
    save();
    renderDrafts();
    renderHole();
    renderSizes();
    renderAll({images: true});
  }

  function updateView(key, changes) {
    revise({...doc, views: {...doc.views, [key]: {...doc.views[key], ...changes}}});
  }

  function setActive(key) {
    if (active === key) return;
    active = key;
    selected = '';
    clearSketch();
    renderImageOptions();
    save();
  }

  function pushEntity(type, points) {
    const count = type === 'polygon' ? 3 : 2;
    const limits = viewSize(doc, active);
    if (points.length < count || (type !== 'polygon' && points.length !== 2)) {
      throw new Error(type === 'polygon' ? '折线轮廓至少需要三个顶点。' : '这个工具需要两个坐标点。');
    }
    if (!points.every(p => p.length === 2 && p.every((value, axis) => Number.isFinite(value) && value >= 0 && value <= limits[axis]))) {
      throw new Error('坐标须位于当前视图的尺寸范围内。');
    }
    if (new Set(points.map(p => p.join(','))).size < count) throw new Error('轮廓的控制点不能重合。');
    const view = doc.views[active];
    const entity = cleanEntity(type, points, role('region').value, role('style').value);
    let modelContour = view.modelContour;
    const entities = [...view.entities];
    if (modelContour && entity.style === 'solid' && entity.role !== 'detail') {
      entities.push(...maskToEntities(modelContour.mask, viewSize(doc, active), 'model-outline-' + active));
      modelContour = null;
    }
    entities.push(entity);
    if (modelContour) modelContour = {...modelContour, signature: entitySignature(entities)};
    updateView(active, {entities, modelContour});
    selected = entity.id;
    renderAll();
  }

  function docFromModel() {
    const source = context.getModel();
    if (!source) throw new Error('先在工坊中选择一个立体模型。');
    const d = exampleDoc('empty');
    // All three views are editable here. Preserve the input model's actual drawing frame.
    const {l, w, h} = getProjectionData(source).d;
    const dimensions = {x: Math.max(.5, l), y: Math.max(.5, w), z: Math.max(.5, h)};
    if (Object.values(dimensions).some(value => value > 30)) throw new Error('此画板使用 0.5–30 单位的共同边界。');
    d.size = dimensions;
    const normalized = {...source, origin: [0, 0, 0]};
    for (const key of KEYS) {
      const entities = modelViewEntities(normalized, key);
      const mask = frameMask(normalized, key, d.size, 96, 96);
      d.views[key] = {entities, image: null, modelContour: {mask: {...mask, bits: [...mask.bits]}, signature: entitySignature(entities)}};
    }
    return d;
  }

  function exactPosition(event) {
    const svg = board.querySelector('svg');
    const matrix = svg?.getScreenCTM();
    if (!matrix) return null;
    const p = svg.createSVGPoint();
    p.x = event.clientX;
    p.y = event.clientY;
    const point = p.matrixTransform(matrix.inverse());
    return [point.x, point.y];
  }

  function localPoint(view, position, snap = true) {
    const step = snap && Number(role('snap').value);
    const limits = viewSize(doc, view);
    return fromBoard(doc, view, position).map((n, i) => short(Math.max(0, Math.min(limits[i], step ? Math.round(n / step) * step : n))));
  }

  function drawingView(position) {
    const key = hitView(doc, position);
    return boardFocus?.isOpen() && key !== active ? null : key;
  }

  function featurePoint(view, position, event) {
    if (!role('features').checked || tool === 'select') return null;
    const entities = doc.views[view].entities;
    let cached = featureCache.get(view);
    if (!cached || cached.entities !== entities) {
      cached = {entities, geometry:featureGeometry(entities)};
      featureCache.set(view, cached);
    }
    const radius = (event.pointerType === 'touch' ? 16 : 11) / boardScreenScale(doc, board.querySelector('svg'));
    return nearestFeature(cached.geometry, localPoint(view, position, false), radius);
  }

  function pointerPoint(view, position, event) {
    hoverFeature = featurePoint(view, position, event);
    if (!hoverFeature) return localPoint(view, position);
    const limits = viewSize(doc, view);
    return hoverFeature.point.map((value,index) => +Math.max(0,Math.min(limits[index],value)).toFixed(5));
  }

  function pointOnLinework(view, point, selectedEntity) {
    const tolerance = 9 / boardScreenScale(doc, board.querySelector('svg'));
    const entities = doc.views[view].entities;
    const candidates = selectedEntity ? entities.filter(entity => entity.id === selectedEntity) : entities;
    let chosen = null, distance = tolerance;
    for (const entity of candidates) for (const {a,b} of segmentsOf(entity)) {
      const du = b[0]-a[0], dv = b[1]-a[1];
      const length = du*du+dv*dv;
      if (!length) continue;
      const t = Math.max(0, Math.min(1, ((point[0]-a[0])*du + (point[1]-a[1])*dv)/length));
      const p = [a[0]+t*du, a[1]+t*dv];
      const gap = Math.hypot(point[0]-p[0], point[1]-p[1]);
      if (gap < distance) { chosen = p; distance = gap; }
    }
    return chosen?.map(short) || point;
  }

  function choosePoint(view, point) {
    if (!picked || picked.view === view) {
      picked = {view, point};
      pickedOther = null;
    } else pickedOther = {view, point};
    depth = null;
    renderAll();
  }

  function drawPreview(points) {
    preview = {type: tool === 'polygon' ? 'polyline' : tool, points, style: role('style').value, role: role('region').value};
    scheduleBoard();
  }

  function beginPointer(event) {
    if (event.button !== 0) return;
    const position = exactPosition(event);
    const header = event.target.closest('[data-pick-view]');
    if (header) {
      setActive(header.dataset.pickView);
      renderAll();
      return;
    }
    if (!position) return;
    const key = drawingView(position);
    if (!key) return;
    setActive(key);
    const point = pointerPoint(key, position, event);
    const client = [event.clientX,event.clientY];
    if (boardFocus?.isOpen()) { board.setPointerCapture(event.pointerId); event.preventDefault(); }
    if (tool === 'point' || tool === 'select' || tool === 'polygon') {
      gesture = {id: event.pointerId, key, client, selection: event.target.closest('[data-entity-id]')?.dataset.entityId || ''};
      if (hoverFeature) scheduleBoard();
      return;
    }
    gesture = {id: event.pointerId, key, client, point};
    if (event.pointerType === 'mouse') board.setPointerCapture(event.pointerId);
  }

  function movePointer(event) {
    if (tool === 'select') return;
    const position = exactPosition(event);
    if (!position) return;
    const inside = drawingView(position) === active;
    const previous = hoverFeature;
    const point = inside ? pointerPoint(active,position,event) : (hoverFeature=null,localPoint(active,position));
    if (gesture?.point && gesture.id === event.pointerId && Math.hypot(event.clientX-gesture.client[0],event.clientY-gesture.client[1]) >= 5) {
      drawPreview([gesture.point, point]);
    } else if (sketch.length && inside) {
      drawPreview([...sketch, point]);
    } else if (previous || hoverFeature) {
      scheduleBoard();
    }
  }

  function endPointer(event) {
    if (!gesture || event.pointerId !== gesture.id) return;
    const start = gesture;
    gesture = null;
    const position = exactPosition(event);
    if (!position) return;
    const distance = Math.hypot(event.clientX-start.client[0],event.clientY-start.client[1]);
    const point = pointerPoint(start.key, position, event);
    try {
      if (tool === 'point') {
        if (distance < 8) choosePoint(start.key, hoverFeature ? point : pointOnLinework(start.key, localPoint(start.key, position, false), start.selection));
      } else if (tool === 'select') {
        if (distance < 8) selected = start.selection === 'preview' ? '' : start.selection;
        renderAll();
      } else if (tool === 'polygon') {
        if (distance >= 8) return;
        if (sketch.length >= 80) throw new Error('一个轮廓最多支持 80 个顶点。');
        if (!sketch.length || sketch.at(-1).join(',') !== point.join(',')) sketch.push(point);
        if (sketch.length > 1) drawPreview(sketch);
        renderToolbar();
      } else if (distance >= 5) {
        pushEntity(tool, [start.point, point]);
      } else if (sketch.length) {
        pushEntity(tool, [sketch[0], point]);
      } else {
        sketch.push(point);
        renderToolbar();
      }
    } catch (error) {
      preview = null;
      renderAll();
      notify(error.message);
    }
  }

  function renderRules(checks) {
    const rules = role('rules');
    rules.replaceChildren();
    for (const item of diagnoses) {
      if (item.ok) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'wk-recon-adjustment wk-recon-warn';
      button.dataset.reconDiagnostic = item.axis;
      button.setAttribute('aria-pressed', String(diagnosticAxis === item.axis));
      const heading = document.createElement('b');
      heading.textContent = `${item.label} · 以${VIEW_NAMES[item.a]}为基准`;
      button.append(heading);
      for (const edge of item.edges) {
        if (!edge.adjustment) continue;
        const line = document.createElement('span');
        line.textContent = `${VIEW_NAMES[item.b]}${edge.boundary}偏差 ${signed(edge.delta)}，向${edge.adjustment.direction}移 ${short(edge.adjustment.amount)} 单位`;
        button.append(line);
      }
      rules.append(button);
    }
    for (const item of extents) {
      const p = document.createElement('p');
      p.classList.toggle('wk-recon-warn', !item.ok);
      p.textContent = `${item.label} · ${VIEW_NAMES[item.a]} / ${VIEW_NAMES[item.b]} · ${item.ok ? '已对齐' : '边界相差 ' + short(item.delta)}`;
      rules.append(p);
    }
    for (const check of checks) {
      const p = document.createElement('p');
      p.classList.toggle('wk-recon-warn', !!check.missed);
      p.textContent = VIEW_NAMES[check.key] + (check.missed ? ` · ${check.missed} 格无法对应到共同实体` : ' · 采样轮廓回投一致');
      rules.append(p);
    }
    for (const {axis,bands} of result?.conflicts || []) {
      const p = document.createElement('p');
      p.className = 'wk-recon-warn';
      const details = bands.slice(0,3).map(({from,to,present,missing})=>
        `${short(from)}–${short(to)} 单位，${VIEW_NAMES[present]}有实体投影，${VIEW_NAMES[missing]}无对应`);
      p.textContent = `${alignmentRule(axis).label} · 轮廓坐标冲突。${details.join('。')}${bands.length>3?`。另有 ${bands.length-3} 处，见画板标记`:''}。`;
      rules.append(p);
    }
  }

  function renderLineEvidence(model, precision=Number(role('precision').value)) {
    let views;
    try {
      if (model && !model.empty) views = Object.fromEntries(KEYS.map(key=>[key,modelViewEntities(model,key)]));
    } catch { /* Retain the source-line markers even when the candidate cannot be projected. */ }
    lineEvidence = reconstructionLineEvidence(doc,views,precision);
    const section = role('line-evidence');
    const {rows,total,tolerance} = lineEvidence;
    section.hidden = !total;
    if (!total) return;
    const list = role('line-list');
    list.replaceChildren();
    const matched = rows.filter(row=>row.status==='matched').length;
    const axisCount = rows.filter(row=>row.status==='axis').length;
    const summary = views
      ? `同位置、同线型 ${matched} 条。${rows.length-matched} 条待核对${axisCount?`，其中 ${axisCount} 条为中心线`:''}。按图线取样，对照容差约 ${short(tolerance)} 单位。`
      : `${total} 条内部图线待对照。生成并选择候选后，可检查它回投出的实线或虚线，中心线需结合孔轴或对称轴查看。`;
    role('line-summary').textContent = summary+(total>rows.length?` 当前标注前 ${rows.length} 条。`:'');
    for (const row of rows) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.reconEvidence = row.key;
      button.setAttribute('aria-pressed',String(row.key===selectedLine));
      button.textContent = `${VIEW_NAMES[row.view]} · ${LINE_TITLES[row.style]} · ${EVIDENCE_TITLES[row.status]}`;
      list.append(button);
    }
  }

  function closeEditor() {
    disposeEditor?.();
    disposeEditor = null;
    editingDraft = null;
    role('editor').replaceChildren();
    role('editor').hidden = true;
  }

  function renderDrafts() {
    role('drafts').hidden = !candidateDrafts.length;
    const list = role('draft-list');
    list.replaceChildren();
    for (const draft of candidateDrafts) {
      const item = document.createElement('div');
      const text = document.createElement('p');
      text.textContent = `${draft.state.name} · ${draft.state.operations.length} 次割补 · ${draft.source===drawingKey?'对应当前三视图':'原图线已变动，继续编辑时请复核'}`;
      const resume = document.createElement('button');
      resume.type = 'button';
      resume.textContent = '继续割补';
      resume.dataset.reconDraft = draft.key;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = '移除草稿';
      remove.dataset.reconRemoveDraft = draft.key;
      remove.setAttribute('aria-label',`移除${draft.state.name}的割补草稿`);
      item.append(text,resume,remove);
      list.append(item);
    }
    const current = models[activeCandidate];
    if (current) action('edit').textContent = candidateDrafts.some(draft=>draft.key===current.draftKey) ? '继续割补此立体' : '割补此立体';
  }

  function updateDraft(draft,state) {
    const current = candidateDrafts.find(item=>item.key===draft.key);
    if (reconstructionDraftKey(state)!==draft.key) return;
    if (!state.operations.length && !current) return;
    if (current && JSON.stringify(current.state.operations)===JSON.stringify(state.operations) && current.state.name===state.name) return;
    const others = candidateDrafts.filter(item=>item.key!==draft.key);
    candidateDrafts = state.operations.length ? [{...draft,state},...others] : others;
    save();
    renderDrafts();
  }

  function focusCandidate(index) {
    const model = models[index];
    if (!model) return;
    if (viewer && activeCandidate === index && !editingDraft) return;
    closeEditor();
    activeCandidate = index;
    for (const button of role('cards').querySelectorAll('[data-recon-candidate]')) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.reconCandidate) === index));
    }
    const stage = role('preview');
    stage.hidden = false;
    role('candidate-actions').hidden = false;
    try {
      if (viewer) viewer.setModel(model);
      else viewer = new ModelViewer(stage, model);
    } catch {
      stage.textContent = '当前浏览器无法开启三维旋转。仍可查看候选的三视图，并导入立体割补。';
    }
    renderLineEvidence(model,result?.precision);
    renderDrafts();
  }

  function closeComparison(restore = false) {
    disposeComparison?.();
    disposeComparison = null;
    role('comparison').hidden = true;
    action('compare').setAttribute('aria-pressed', 'false');
    action('compare').textContent = '并排比较候选差异';
    if (restore && activeCandidate >= 0) focusCandidate(activeCandidate);
  }

  function compareCandidates() {
    if (disposeComparison) { closeComparison(true); return; }
    if (models.length < 2) return;
    const panel = role('comparison');
    viewer?.dispose();
    viewer = null;
    role('preview').hidden = true;
    closeEditor();
    renderLineEvidence(models[activeCandidate],result?.precision);
    panel.hidden = false;
    action('compare').setAttribute('aria-pressed', 'true');
    action('compare').textContent = '返回单个候选';
    disposeComparison = mountCandidateComparison(panel, result.candidates, models, doc.size, activeCandidate);
    panel.scrollIntoView({behavior:'smooth',block:'nearest'});
  }

  function buildCandidate(candidate) {
    const {state} = editableCandidate(candidate, doc, 'three-view');
    const built = buildProject(state);
    if (built.empty) {
      built.geometry.dispose();
      throw new Error('立体过小，无法显示。请增大模型尺寸。');
    }
    return {
      ...built, name: candidate.name, level: '三视图推导', id: crypto.randomUUID?.() || candidate.name,
      builderState: state, draftKey:reconstructionDraftKey(state), components: candidate.components,holeCheck:candidate.holeCheck,
    };
  }

  function showResults(data) {
    if (data.id !== request || abort.signal.aborted) return;
    pendingSolve = null;
    action('check').disabled = false;
    action('generate').disabled = false;
    const status = role('status');
    if (data.error) {
      status.textContent = data.error;
      return;
    }
    result = data;
    renderBoard();
    renderRules(data.checks);
    renderLineEvidence();
    if (data.missing.length) {
      status.textContent = `请先补齐${data.missing.map(k => VIEW_NAMES[k]).join('、')}的闭合外轮廓。`;
      return;
    }
    const cut=data.cut;
    if(cut?.tooFine||cut?.bottomUnconfirmed||cut?.openingUnconfirmed||cut?.outlineMismatch||cut?.blindMarkedThrough){
      const mismatch=cut.outlineMismatch;
      if(mismatch){
        status.textContent=`${VIEW_NAMES[hole.view]}上的红色虚圈对应输入孔口，蓝色实圈对应题图圆口。题图圆心 (${short(mismatch.u)}, ${short(mismatch.v)})，直径 Ø${short(mismatch.diameter)}。请核对孔口坐标和尺寸。`;
      }else if(cut.blindMarkedThrough){
        status.textContent='这个孔口在题图中标为贯通空区。如题意为盲孔，请把圆口改画为内部图线，再检查孔深。';
      }else if(cut.openingUnconfirmed){
        status.textContent='无法确认这个孔口。请核对圆心和直径是否在实体内。已画出的通孔可用「圆」工具描出圆口，并标记为贯通空区。';
      }else if(cut.bottomUnconfirmed){
        status.textContent=`红色虚圈标出待核对的孔口。开孔侧最薄处连续材料约 ${short(cut.available)} 单位，当前深度无法在同一段材料内保留孔底。请核对开孔方向、孔深或提高网格精度。`;
      }else{
        status.textContent='当前网格不足以确认给定的孔径或深度。可提高精度，再核对原题尺寸。';
      }
      return;
    }
    const preciseMismatch = diagnoses.some(rule => !rule.ok);
    const borderMismatch = preciseMismatch || extents.some(rule => !rule.ok);
    if (!data.compatible || borderMismatch) {
      const border = preciseMismatch ? '在校核项目中点选一条偏差，查看红圈与建议移动方向。' : borderMismatch ? '检查红框中与共同基准不一致的图线。' : '';
      const lost = data.compatible ? '' : '红色填块标出回投无法覆盖的位置。';
      status.textContent = data.conflicts?.length ? '轮廓坐标存在冲突。查看橙色和蓝色区段，修正共同轴上的轮廓后再生成。' : (data.cut?'应用孔条件后，与给定轮廓存在偏差。':'当前三幅图存在对齐或网格回投偏差。') + border + lost;
      return;
    }
    try {
      for (const candidate of data.candidates) models.push(buildCandidate(candidate));
      role('cards').innerHTML = models.map((model, i) => `<button data-recon-candidate="${i}" aria-pressed="false" aria-label="观察${model.name}${model.holeCheck?'，'+holeCheckText(model.holeCheck):''}">
        <b>${model.name}</b><small>体积约 ${short(model.volume)} 立方单位 · ${model.components} 个连通部分</small>
        ${model.holeCheck?`<small data-recon-candidate-hole>${holeCheckText(model.holeCheck)}</small>`:''}
        ${projectionSVG(model, {guides: false, hidden: true})}
      </button>`).join('');
      const count = models.length;
      action('compare').hidden = count < 2;
      let summary = count > 1
        ? `找到 ${count} 个轮廓相容的候选。比较各自的内部棱线，或选择一个继续割补。`
        : count === 1
          ? '找到一个轮廓相容的候选。网格范围内还可能存在其他内部结构。'
          : '共同尺寸与采样轮廓通过回投检查。内部图线可生成候选后继续核对。';
      if (count&&data.cut) {
        summary=`找到 ${count} 个同时满足轮廓和孔条件的候选。可在各候选下查看孔条件核对结果。`;
        if (data.rejectedForHole) summary+='会破坏孔口、通道或孔底的缺角方案已排除。';
      } else if (data.cut) {
        summary='三幅采样轮廓与孔条件相容。生成候选后可查看各自的孔条件核对结果。';
      }
      status.textContent=summary;
      if (count) focusCandidate(0);
    } catch (error) {
      disposeCandidates();
      status.textContent = '轮廓检查完成，立体暂时无法生成。' + error.message;
    }
  }

  function solve(generate) {
    clearSolve();
    const outlineViews = Object.fromEntries(KEYS.map(key=>{
      const view = doc.views[key];
      return [key,{...view,entities:view.entities.filter(e=>e.role==='outline'&&e.style==='solid')}];
    }));
    extents = extentCheck({...doc,views:outlineViews});
    diagnoses = outlineAlignments(doc);
    renderBoard();
    const overflow = KEYS.filter(key => {
      const limits = viewSize(doc, key);
      const view = doc.views[key];
      const outside = p => p.some((n, i) => n < -.001 || n > limits[i] + .001);
      if (view.modelContour) return view.entities.some(entity => entityPoints(entity).some(outside));
      return contourRegions(view).some(region => region.points.some(outside));
    });
    if (overflow.length) {
      renderRules([]);
      role('status').textContent = `${overflow.map(k => VIEW_NAMES[k]).join('、')}有轮廓超出共同图幅。请调大尺寸或修正轮廓坐标后再检查。`;
      return;
    }
    action('check').disabled = true;
    action('generate').disabled = true;
    role('status').textContent = generate ? '正在校核三幅轮廓并生成立体…' : '正在核对三幅轮廓…';
    pendingSolve = {id: request, doc, precision: Number(role('precision').value), generate, hole};
    if (worker) worker.postMessage(pendingSolve);
    else solveInPage(pendingSolve);
  }

  function solveInPage({id, doc, precision, generate, hole}) {
    setTimeout(() => {
      if (id !== request || abort.signal.aborted) return;
      try { showResults({id, precision, ...reconstructThreeViews(doc, precision, generate, hole)}); }
      catch (error) { showResults({id, error: error.message}); }
    }, 0);
  }

  function openEditor(saved = null) {
    const model = models[activeCandidate];
    if (!saved && !model) return;
    const existing = saved || candidateDrafts.find(draft=>draft.key===model.draftKey);
    if (!existing && candidateDrafts.length>=RECONSTRUCTION_DRAFT_LIMIT) {
      notify(`当前工程已保存 ${RECONSTRUCTION_DRAFT_LIMIT} 份割补草稿。可继续编辑现有草稿，或移除一份后新增。`);
      role('drafts').scrollIntoView({behavior:'smooth',block:'nearest'});
      return;
    }
    if (disposeComparison) closeComparison(!!model);
    closeEditor();
    const draft = existing || {key:model.draftKey,source:drawingKey,state:model.builderState};
    editingDraft = draft.key;
    const section = role('editor');
    section.hidden = false;
    section.innerHTML = `<h3>编辑候选立体</h3><p class="wk-note">圈选多边形，指定割补方向和深度。已完成的操作会保存为候选草稿。${draft.source!==drawingKey?'这份草稿来自先前的图线，下方会对照当前三视图。':''}${hole?'生成候选时会核对孔条件。割补后请在三维预览中复核孔的形状。':''}</p><div class="wk-recon-check-list" data-recon-edit-check role="status"></div><div data-recon-builder></div>`;
    const check = section.querySelector('[data-recon-edit-check]');
    let confirmed = false;
    let comparison = null;
    disposeEditor = mountBuilder(section.querySelector('[data-recon-builder]'), {
      initial: draft.state,
      embedded: true,
      draftKey: null,
      toast: notify,
      onStateChange: state => updateDraft(draft,state),
      onBuild: edited => {
        confirmed = false;
        comparison = null;
        section.querySelector('[data-build="use"]').textContent = '采用已割补的模型';
        renderLineEvidence(edited);
        if (edited.empty) {
          check.textContent = '当前立体为空。补体或撤销后可重新对照三幅图。';
          return;
        }
        try { comparison = compareEditedSolid(edited,doc,Number(role('precision').value),{views:KEYS,reference:false}); }
        catch { check.textContent = '暂时无法回投核对三幅外轮廓。'; return; }
        check.replaceChildren();
        const heading = document.createElement('b');
        heading.textContent = comparison.ready
          ? comparison.matches ? '割补后的三幅采样轮廓仍与题图对应' : '割补后的轮廓与图纸有偏差'
          : `${VIEW_NAMES[comparison.missing]}需要闭合外轮廓才能对照`;
        check.append(heading);
        for (const {key,missed,added} of comparison.checks || []) {
          const row = document.createElement('p');
          row.textContent = `${VIEW_NAMES[key]} · ${missed||added?`少 ${missed} 格，多 ${added} 格`:'采样轮廓一致'}`;
          check.append(row);
        }
      },
      onUse: edited => {
        if (!comparison?.matches && !confirmed) {
          confirmed = true;
          edited.geometry.dispose();
          section.querySelector('[data-build="use"]').textContent = '确认采用当前模型';
          notify('当前模型仍有轮廓偏差或待核对的视图。核对后可点击「确认采用当前模型」。');
          return;
        }
        context.useModel(edited, {inProjectFrame:true});
        notify('已设为工坊当前模型。');
      },
    });
    const use = section.querySelector('[data-build="use"]');
    use.textContent = '采用已割补的模型';
    section.scrollIntoView({behavior: 'smooth', block: 'start'});
  }

  async function changeImage(key, file) {
    const data = await normalizeDrawingImage(file);
    if (abort.signal.aborted) return;
    const [w, h] = viewSize(doc, key);
    const image = {data, u: 0, v: 0, w, h, opacity: .55, useMask: false, mask: null};
    updateView(key, {image, modelContour: null});
    notify('底图已载入。完成原点与比例校准后，可以描图或提取轮廓。');
  }

  function placedImage() {
    const current = doc.views[active].image;
    if (!current) throw new Error('当前视图没有底图。');
    const image = {...current};
    for (const key of ['u', 'v', 'w', 'h', 'opacity']) {
      const input = $(`[data-recon-image="${key}"]`);
      const value = input.valueAsNumber;
      if (!(value >= Number(input.min) && value <= Number(input.max))) throw new Error('请检查底图位置、尺寸和透明度。');
      image[key] = value;
    }
    return image;
  }

  async function extractCurrent() {
    const key = active;
    const original = doc.views[key].image;
    const image = placedImage();
    const threshold = $('[data-recon-image="threshold"]').valueAsNumber;
    if (!(threshold >= 30 && threshold <= 245)) throw new Error('提取阈值应在 30–245 之间。');
    const filled = $('[data-recon-image="filled"]').checked;
    const mask = await extractDrawing(image.data, threshold, filled);
    if (abort.signal.aborted || doc.views[key].image !== original) return;
    if (!mask.bits.some(Boolean)) throw new Error('没有提取到封闭轮廓。可调节阈值，或在底图上手动描绘。');
    updateView(key, {image: {...image, useMask: true, mask}, modelContour: null});
    notify('轮廓已提取。图面文字、虚线和孔洞仍需按需要手动描绘。');
  }

  const commands = {
    'use-hole':()=>{
      const values=Object.fromEntries([...container.querySelectorAll('[data-recon-hole]')].map(control=>[control.dataset.reconHole,control.type==='number'?control.valueAsNumber:control.value]));
      const next=reconstructionHole(values,doc.size);
      if(!next){role('hole-note').textContent='请填图幅内的圆心、有效孔径和深度。盲孔深度须小于轴向尺寸。';return;}
      setHole(next);
    },
    'clear-hole':()=>setHole(null),
    example: () => {hole=null;revise(exampleDoc(role('example').value));},
    source: () => {const next=docFromModel();hole=null;revise(next);},
    sizes: () => {
      const size = Object.fromEntries(Object.keys(AXIS_NAMES).map(axis => [axis, $(`[data-recon-field="${axis}"]`).valueAsNumber]));
      if (!Object.values(size).every(n => n >= .5 && n <= 30)) throw new Error('共同尺寸应在 0.5–30 单位之间。');
      const next = {...doc, size};
      next.views = Object.fromEntries(KEYS.map(key => {
        const view = doc.views[key];
        return [key, {...view, modelContour: contourOnNewFrame(view.modelContour, viewSize(doc, key), viewSize(next, key))}];
      }));
      revise(next);
    },
    undo: () => {
      if (!undo.length) return;
      redo.push(doc);
      revise(undo.pop(), false);
    },
    redo: () => {
      if (!redo.length) return;
      undo.push(doc);
      revise(redo.pop(), false);
    },
    finish: () => pushEntity('polygon', sketch),
    focus: () => boardFocus.open(),
    cancel: () => {
      clearSketch();
      renderAll();
    },
    'point-clear': () => {
      picked = pickedOther = depth = null;
      renderAll();
    },
    coordinates: () => {
      if (tool === 'point' || tool === 'select') throw new Error('请先选择直线、矩形、折线轮廓、圆或椭圆。');
      const points = role('coordinates').value.trim().split(/[;；\n]+/).filter(line => line.trim()).map(line =>
        line.trim().split(/[,，\s]+/).map(Number),
      );
      pushEntity(tool, points);
      role('coordinates').value = '';
    },
    remove: () => {
      const view = doc.views[active];
      const entities = view.entities.filter(e => e.id !== selected);
      const modelContour = view.modelContour ? {...view.modelContour, signature: entitySignature(entities)} : null;
      updateView(active, {entities, modelContour});
    },
    clear: () => updateView(active, {entities: [], modelContour: null}),
    upload: () => {
      imageView = active;
      role('file').click();
    },
    'upload-sheet': () => role('sheet-file').click(),
    place: () => updateView(active, {image: placedImage(), modelContour: null}),
    extract: extractCurrent,
    'disable-mask': () => updateView(active, {image: {...doc.views[active].image, useMask: false}}),
    'remove-image': () => updateView(active, {image: null}),
    check: () => solve(false),
    generate: () => solve(true),
    compare: compareCandidates,
    edit: () => openEditor(),
    adopt: () => {
      const model = models[activeCandidate];
      if (!model) return;
      context.useModel({...model, geometry: model.geometry.clone(), builderState: copy(model.builderState)}, {inProjectFrame:true});
      notify('已设为工坊当前模型。');
    },
    handoff: () => {
      if (!models[activeCandidate]) return;
      commands.adopt();
      context.openTool?.('modeling');
    },
  };

  function selectTool(next) {
    tool = next;
    clearSketch();
    renderAll();
    save();
  }

  boardFocus = mountDrawingFocus(container,board.parentElement,board,{
    tools:TOOLS,getView:()=>active,getTool:()=>tool,
    selectView:key=>{setActive(key);renderAll();},selectTool,
    canUndo:()=>undo.length>0,canRedo:()=>redo.length>0,undo:commands.undo,redo:commands.redo,
    canClosePolygon:()=>tool==='polygon'&&sketch.length>=3,closePolygon:commands.finish,
    refresh:()=>{hoverFeature=null;renderAll();},
  });

  listen(container, 'click', async event => {
    const control = event.target.closest('[data-recon-tool], [data-recon-do], [data-recon-candidate], [data-recon-diagnostic], [data-recon-evidence], [data-recon-draft], [data-recon-remove-draft]');
    if (!control || control.disabled) return;
    try {
      const command = control.dataset.reconDo;
      if (command) await commands[command]();
      else if (control.dataset.reconTool) {
        selectTool(control.dataset.reconTool);
      } else if (control.dataset.reconDiagnostic) {
        const axis = control.dataset.reconDiagnostic;
        diagnosticAxis = diagnosticAxis === axis ? null : axis;
        renderBoard();
        renderRules(result?.checks || []);
        role('rules').querySelector(`[data-recon-diagnostic="${axis}"]`)?.focus({preventScroll:true});
      } else if (control.dataset.reconEvidence) {
        const item = lineEvidence?.rows.find(row=>row.key===control.dataset.reconEvidence);
        if (!item) return;
        selectedLine = item.key;
        setActive(item.view);
        renderAll();
        role('line-list').querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed',String(button===control)));
        board.scrollIntoView({behavior:'smooth',block:'nearest'});
      } else if (control.dataset.reconDraft) {
        const draft = candidateDrafts.find(item=>item.key===control.dataset.reconDraft);
        if (draft) openEditor(draft);
      } else if (control.dataset.reconRemoveDraft) {
        const key = control.dataset.reconRemoveDraft;
        if (editingDraft===key) { closeEditor(); renderLineEvidence(models[activeCandidate],result?.precision); }
        candidateDrafts = candidateDrafts.filter(draft=>draft.key!==key);
        renderDrafts();
        save();
        notify('已移除这份割补草稿。');
      } else {
        if (disposeComparison) closeComparison();
        focusCandidate(Number(control.dataset.reconCandidate));
      }
    } catch (error) { notify(error.message); }
  });
  listen(board, 'pointerdown', beginPointer);
  listen(board, 'pointermove', movePointer);
  listen(board, 'pointerup', endPointer);
  listen(board,'pointerleave',()=>{if(!gesture&&hoverFeature){hoverFeature=null;scheduleBoard();}});
  listen(board, 'pointercancel', () => {
    gesture = preview = null;
    renderAll();
  });
  listen(board, 'keydown', event => {
    const header = event.target.closest('[data-pick-view]');
    if (header && ['Enter', ' '].includes(event.key)) {
      event.preventDefault();
      setActive(header.dataset.pickView);
      renderAll();
      board.querySelector(`[data-pick-view="${active}"]`)?.focus({preventScroll: true});
    }
  });
  listen(role('view'), 'change', event => {
    setActive(event.target.value);
    renderAll();
  });
  listen(role('snap'), 'change', () => { renderBoard(); save(); });
  listen(role('features'), 'change', () => { hoverFeature=null; renderBoard(); save(); });
  for (const key of ['precision','style','region']) listen(role(key), 'change', save);
  listen(role('entities'), 'change', event => {
    selected = event.target.value;
    renderAll();
  });
  const holePicker=$('[data-recon-hole="view"]'),holeKind=$('[data-recon-hole="kind"]');
  function updateHoleFields(){
    const [u,v]=VIEW_AXES[holePicker.value];
    for(const [field,axis] of [['u',u],['v',v]]){
      const input=$(`[data-recon-hole="${field}"]`);
      input.max=doc.size[axis];
      input.parentElement.firstChild.textContent='圆心 '+axis.toUpperCase();
    }
    $('[data-recon-hole="depth"]').disabled=holeKind.value==='through';
  }
  listen(holePicker,'change',updateHoleFields);
  listen(holeKind,'change',updateHoleFields);
  listen(role('depth'), 'input', event => {
    depth = event.target.valueAsNumber;
    pickedOther = null;
    renderBoard();
    renderPointStatus();
  });
  listen(role('depth-number'), 'change', event => {
    const value = event.target.valueAsNumber;
    if (!picked || !(value >= 0 && value <= Number(event.target.max))) {
      renderPointStatus();
      return;
    }
    depth = value;
    pickedOther = null;
    renderBoard();
    renderPointStatus();
  });
  listen(role('file'), 'change', async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    try { await changeImage(imageView || active, file); }
    catch (error) { notify(error.message); }
  });
  listen(role('sheet-file'), 'change', async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    try { await sheetPicker.open(file); }
    catch (error) { notify(error.message); }
  });
  try {
    worker = new Worker(new URL('./workshop-reconstruction-worker.js?v=20261202-v29', import.meta.url), {type: 'module'});
    worker.onmessage = event => showResults(event.data);
    worker.onerror = () => {
      worker?.terminate();
      worker = null;
      if (pendingSolve) solveInPage(pendingSolve);
    };
  } catch {}
  renderHole();
  renderSizes();
  renderAll({images: true});
  renderDrafts();
  renderLineEvidence();
  return () => {
    abort.abort();
    boardFocus.dispose();
    cancelAnimationFrame(paintFrame);
    request++;
    worker?.terminate();
    sheetPicker.dispose();
    disposeCandidates();
  };
}
