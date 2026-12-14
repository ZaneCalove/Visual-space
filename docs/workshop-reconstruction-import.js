import {KEYS, VIEW_NAMES} from './completion-core.js?v=20261130-learning-v22';
import {calibrateCrop, normalizeCrop} from './workshop-reconstruction-core.js?v=20261202-v29';
import {perspectivePlan, rectifyRgba} from './workshop-reconstruction-perspective.js?v=20261128-engineering';

const COLORS = {front: '#a95531', top: '#266e88', left: '#44754d'};
const FIX = value => Number(value.toFixed(3));
const MODES = {crop: '拖动框选', length: '点两个标尺端点', origin: '点图纸原点'};
const CORNERS = ['左上', '右上', '右下', '左下'];
const emptyViews = () => Object.fromEntries(KEYS.map(key => [key, {crop: null, points: [], length: NaN, origin: null}]));

function decodeImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('无法读取这张图。'));
    image.src = src;
  });
}

export async function normalizeDrawingImage(file, maxSide = 850) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 12 * 1024 * 1024) {
    throw new Error('请选择 12 MB 以内的 PNG、JPG 或 WebP。');
  }
  const url = URL.createObjectURL(file);
  try {
    const image = await decodeImage(url);
    const factor = Math.min(1, maxSide / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * factor));
    canvas.height = Math.max(1, Math.round(image.height * factor));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', .88);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function mountSheetCrops(root, {onApply, toast}) {
  const abort = new AbortController();
  let source = null;
  let sheetVersion = 0;
  let views = {};
  let active = 'front';
  let mode = 'crop';
  let drag = null;
  let rectification = null;
  let previousPicture = null;
  root.innerHTML = `<div class="wk-recon-crop-controls">
    <h3>整张三视图拆分</h3>
    <p class="wk-note">先给主视、俯视和左视各画一个框，再在每幅图上点两个相距已知的端点。斜拍的照片可从纸张四角校正后再框选。</p>
    <div class="wk-recon-actions">
      <button data-crop="rectify" type="button">校正照片透视</button>
      <button data-crop="restore-photo" type="button" hidden>恢复上一步照片</button>
    </div>
    <div class="wk-recon-rectify-controls" data-crop="rectify-panel" hidden>
      <div class="wk-recon-actions">
        <label>纸张比例 <select data-crop="paper-ratio" aria-label="校正后的纸张比例">
          <option value="auto">根据边长估计</option>
          <option value="portrait">A 系列纸张 · 竖向</option>
          <option value="landscape">A 系列纸张 · 横向</option>
        </select></label>
        <button data-crop="rectify-reset" type="button">重新点选四角</button>
        <button data-crop="rectify-preview" type="button">生成校正预览</button>
        <button data-crop="rectify-apply" class="primary" type="button" hidden>采用校正图</button>
        <button data-crop="rectify-cancel" type="button">回到框选</button>
      </div>
    </div>
    <div class="wk-recon-crop-inputs" data-crop="crop-inputs">
    <div class="wk-recon-actions">
      <label>当前裁切 <select data-crop="view">${KEYS.map(key => `<option value="${key}">${VIEW_NAMES[key]}</option>`).join('')}</select></label>
      ${Object.entries(MODES).map(([key, text]) => `<button data-crop-mode="${key}" type="button" aria-pressed="false">${text}</button>`).join('')}
    </div>
    <div class="wk-recon-actions">
      <label>标尺两端实际距离 <input data-crop="length" type="number" min=".01" max="60" step="any" placeholder="模型单位"></label>
      <button data-crop="clear" type="button">重画当前框</button>
    </div>
    <details><summary>用像素坐标精确框选</summary>
      <div class="wk-recon-actions">${Object.entries({x:'左', y:'上', w:'宽', h:'高'}).map(([key, name]) => `<label>${name} <input data-crop-coord="${key}" type="number" min="0" step="1"></label>`).join('')}
      <button data-crop="coordinates" type="button">设定裁切框</button></div>
      <p class="wk-note">默认取裁切框的坐标角为原点。也可以用「点图纸原点」重新定位。</p>
    </details>
    </div>
    <p data-crop="status" aria-live="polite" role="status"></p>
  </div>
  <div class="wk-recon-crop-stage"><svg role="img" aria-label="可框选的三视图照片" tabindex="0"><image/><g data-crop="marks"></g></svg></div>
  <div class="wk-recon-actions"><span data-crop="summary" aria-live="polite"></span><button data-crop="apply" class="primary" type="button">导入三幅校准底图</button><button data-crop="cancel" type="button">关闭</button></div>`;
  const item = key => root.querySelector(`[data-crop="${key}"]`);
  const listen = (element, event, fn) => element.addEventListener(event, fn, {signal: abort.signal});
  const svg = root.querySelector('svg');
  const view = () => views[active];
  const calibrated = key => {
    const {crop, points, length, origin} = views[key];
    return calibrateCrop(crop, points, length, key, origin);
  };

  function displaySource(image) {
    svg.setAttribute('viewBox', `0 0 ${image.width} ${image.height}`);
    const background = svg.querySelector('image');
    background.setAttribute('href', image.src);
    background.setAttribute('width', image.width);
    background.setAttribute('height', image.height);
  }

  function coords(event) {
    const matrix = svg.getScreenCTM();
    if (!matrix) return null;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return [point.x, point.y];
  }

  function renderMarks() {
    const dimension = Math.max(source.width, source.height);
    const dot = dimension * .009;
    const marks = [];
    if (rectification) {
      const {points, preview} = rectification;
      if (!preview && points.length) {
        marks.push(`<path d="M${points.map(point => point.join(',')).join('L')}${points.length === 4 ? 'Z' : ''}" fill="${points.length === 4 ? '#2257d6' : 'none'}" fill-opacity=".11" stroke="#2257d6" stroke-width="2.5" vector-effect="non-scaling-stroke"/>`);
        for (const [i,[x,y]] of points.entries()) {
          marks.push(`<circle cx="${x}" cy="${y}" r="${dot}" fill="#2257d6" stroke="#fff" stroke-width="1.5" vector-effect="non-scaling-stroke"/><text x="${x+dot*1.4}" y="${Math.max(dot*2.1,y-dot*.55)}" font-size="${dot*2}" fill="#1346b8" stroke="#fff" stroke-width="${dot*.27}" paint-order="stroke">${i+1} ${CORNERS[i]}</text>`);
        }
      }
      item('marks').innerHTML = marks.join('');
      return;
    }
    for (const key of KEYS) {
      const {crop, points, origin} = views[key];
      if (!crop) continue;
      const color = COLORS[key];
      marks.push(`<rect x="${crop.x}" y="${crop.y}" width="${crop.w}" height="${crop.h}" fill="${color}" fill-opacity="${key === active ? '.12' : '.06'}" stroke="${color}" stroke-width="${key === active ? '3' : '1.5'}" vector-effect="non-scaling-stroke"/>`);
      marks.push(`<text x="${crop.x + dot}" y="${crop.y + dot * 2}" font-size="${dot * 2.1}" fill="${color}" stroke="#fff" stroke-width="${dot * .28}" paint-order="stroke">${VIEW_NAMES[key]}</text>`);
      if (points.length === 2) {
        marks.push(`<line x1="${points[0][0]}" y1="${points[0][1]}" x2="${points[1][0]}" y2="${points[1][1]}" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke"/>`);
      }
      for (const [i, point] of [...points, ...(origin ? [origin] : [])].entries()) {
        const isOrigin = point === origin;
        marks.push(`<circle cx="${point[0]}" cy="${point[1]}" r="${dot * .6}" fill="${color}" stroke="#fff" stroke-width="1.5" vector-effect="non-scaling-stroke"/><text x="${point[0] + dot}" y="${point[1] - dot * .6}" fill="${color}" font-size="${dot * 1.9}" stroke="#fff" stroke-width="${dot * .26}" paint-order="stroke">${isOrigin ? 'O' : i+1}</text>`);
      }
    }
    const preview = drag && normalizeCrop(drag.start, drag.end, source.width, source.height);
    if (preview) {
      const {x, y, w, h} = preview;
      marks.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${COLORS[active]}" stroke-width="2.5" stroke-dasharray="6 3" vector-effect="non-scaling-stroke"/>`);
    }
    item('marks').innerHTML = marks.join('');
  }

  function render(message = '', updateLengthField = true) {
    if (!source) return;
    item('rectify').disabled = Boolean(rectification);
    item('restore-photo').hidden = !previousPicture || Boolean(rectification);
    item('rectify-panel').hidden = !rectification;
    item('crop-inputs').hidden = Boolean(rectification);
    if (rectification) {
      const {points, preview, busy} = rectification;
      item('status').textContent = message || (busy ? '正在校正照片…'
        : preview ? '校正预览已生成。采用后，可在拉正的图纸上重新框选三幅图。'
        : points.length === 4 ? '已选满四角，可生成校正预览。' : `请点图纸${CORNERS[points.length]}角，按左上、右上、右下、左下的顺序。`);
      item('rectify-reset').disabled = busy || points.length === 0;
      item('paper-ratio').disabled = busy;
      item('rectify-preview').disabled = busy || points.length !== 4;
      item('rectify-apply').hidden = !preview;
      item('summary').textContent = '透视校正';
      item('apply').disabled = true;
      renderMarks();
      return;
    }
    const {crop, length, points} = view();
    item('view').value = active;
    if (updateLengthField) item('length').value = Number.isFinite(length) ? length : '';
    item('clear').disabled = !crop;
    for (const input of root.querySelectorAll('[data-crop-coord]')) input.value = crop?.[input.dataset.cropCoord] ?? '';
    for (const button of root.querySelectorAll('[data-crop-mode]')) {
      button.setAttribute('aria-pressed', String(button.dataset.cropMode === mode));
      button.disabled = button.dataset.cropMode !== 'crop' && !crop;
    }
    const ready = calibrated(active);
    const wrongLength = Number.isFinite(length) && points.length === 2 && !ready;
    item('status').textContent = message || (ready
      ? `${VIEW_NAMES[active]}已校准。底图 ${FIX(ready.w)} × ${FIX(ready.h)} 模型单位。可以切换到另一幅图。`
      : wrongLength ? '无法按此长度校准。检查端点间距与输入长度，校准后宽高须在 0.01–60 单位内。'
      : mode === 'crop' ? `请在照片上拖出${VIEW_NAMES[active]}的框，尽量裁掉尺寸说明和其他视图。`
      : mode === 'origin' ? '请在当前框内点选当地坐标原点。'
      : points.length === 1 ? '再选择第二个端点，然后输入两点实际距离。'
      : points.length === 2 ? '请输入两个端点的实际距离。'
      : '请在当前框内选择第一个标尺端点。');
    const completed = KEYS.filter(calibrated).length;
    item('summary').textContent = `已校准 ${completed} / 3 幅`;
    item('apply').disabled = completed !== KEYS.length;
    renderMarks();
  }

  function selectCrop(crop) {
    if (!crop) { render('裁切框太小。请框选完整的一幅视图。'); return; }
    views[active] = {crop, points: [], length: NaN, origin: null};
    mode = 'length';
    render();
  }

  function close() {
    sheetVersion++;
    source = drag = rectification = previousPicture = null;
    root.hidden = true;
    svg.querySelector('image').removeAttribute('href');
    item('marks').replaceChildren();
  }

  async function open(file) {
    const version = ++sheetVersion;
    const data = await normalizeDrawingImage(file, 1700);
    const image = await decodeImage(data);
    if (version !== sheetVersion || abort.signal.aborted) return;
    source = image;
    rectification = previousPicture = drag = null;
    views = emptyViews();
    active = 'front';
    mode = 'crop';
    root.hidden = false;
    displaySource(image);
    render();
    root.scrollIntoView({behavior: 'smooth', block: 'start'});
  }

  listen(svg, 'pointerdown', event => {
    if (!source || event.button !== 0) return;
    const point = coords(event);
    if (!point) return;
    event.preventDefault();
    if (rectification) {
      if (rectification.busy || rectification.preview || rectification.points.length === 4) return;
      const [x,y] = point;
      if (x < 0 || x > source.width || y < 0 || y > source.height) { render('请在照片内点选纸角。'); return; }
      rectification.points.push(point);
      render();
      return;
    }
    if (mode === 'crop') {
      drag = {id: event.pointerId, start: point, end: point};
      svg.setPointerCapture(event.pointerId);
      return;
    }
    const {x, y, w, h} = view().crop;
    if (point[0] < x || point[0] > x + w || point[1] < y || point[1] > y + h) {
      render('请在当前的裁切框内选择。');
      return;
    }
    if (mode === 'origin') view().origin = point;
    else {
      if (view().points.length === 2) view().points = [];
      view().points.push(point);
    }
    render(mode === 'origin' ? '原点已设置。校准后会按此原点在画板上定位。' : '');
  });
  listen(svg, 'pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    drag.end = coords(event) || drag.end;
    renderMarks();
  });
  listen(svg, 'pointerup', event => {
    if (!drag || drag.id !== event.pointerId) return;
    const {start, end} = drag;
    drag = null;
    selectCrop(normalizeCrop(start, coords(event) || end, source.width, source.height));
  });
  listen(svg, 'pointercancel', () => { drag = null; if (source) renderMarks(); });
  listen(item('view'), 'change', event => {
    active = event.target.value;
    mode = view().crop ? 'length' : 'crop';
    render();
  });
  listen(item('length'), 'input', event => {
    view().length = event.target.valueAsNumber;
    render('', false);
  });
  listen(root, 'click', event => {
    const choice = event.target.closest('[data-crop-mode]');
    if (!choice) return;
    mode = choice.dataset.cropMode;
    render();
  });
  listen(item('coordinates'), 'click', () => {
    const inputs = [...root.querySelectorAll('[data-crop-coord]')].map(input => input.valueAsNumber);
    const [x, y, w, h] = inputs;
    if (!inputs.every(Number.isFinite) || w <= 0 || h <= 0) { render('请填写完整的裁切框像素坐标。'); return; }
    selectCrop(normalizeCrop([x, y], [x+w, y+h], source.width, source.height));
  });
  listen(item('clear'), 'click', () => {
    views[active] = {crop: null, points: [], length: NaN, origin: null};
    mode = 'crop';
    render();
  });
  listen(item('rectify'), 'click', () => {
    rectification = {points: [], preview: null, busy: false};
    drag = null;
    render();
  });
  listen(item('rectify-reset'), 'click', () => {
    rectification = {points: [], preview: null, busy: false};
    displaySource(source);
    render();
  });
  listen(item('paper-ratio'), 'change', () => {
    rectification.preview = null;
    displaySource(source);
    render();
  });
  listen(item('rectify-preview'), 'click', async () => {
    const state = rectification;
    state.busy = true;
    render();
    try {
      await new Promise(requestAnimationFrame);
      if (rectification !== state || abort.signal.aborted) return;
      const ratio = {portrait:210/297,landscape:297/210}[item('paper-ratio').value];
      const plan = perspectivePlan(state.points, {ratio});
      const input = document.createElement('canvas');
      input.width = source.width;
      input.height = source.height;
      const canvas = input.getContext('2d', {willReadFrequently:true});
      canvas.drawImage(source,0,0);
      const pixels = rectifyRgba(canvas.getImageData(0,0,input.width,input.height), plan);
      const output = document.createElement('canvas');
      output.width = plan.width;
      output.height = plan.height;
      output.getContext('2d').putImageData(new ImageData(pixels,plan.width,plan.height),0,0);
      const preview = await decodeImage(output.toDataURL('image/jpeg',.92));
      if (rectification !== state || abort.signal.aborted) return;
      state.preview = preview;
      state.busy = false;
      displaySource(preview);
      render();
    } catch (error) {
      if (rectification !== state || abort.signal.aborted) return;
      state.busy = false;
      render(error.message || '照片校正未完成，请重新点选四角。');
    }
  });
  listen(item('rectify-cancel'), 'click', () => {
    rectification = null;
    displaySource(source);
    render();
  });
  listen(item('rectify-apply'), 'click', () => {
    if (!rectification?.preview) return;
    previousPicture = {source, views, active, mode};
    source = rectification.preview;
    rectification = null;
    active = 'front';
    mode = 'crop';
    views = emptyViews();
    displaySource(source);
    render('已采用校正图。现在可框选并按已知长度校准三幅视图。');
  });
  listen(item('restore-photo'), 'click', () => {
    if (!previousPicture) return;
    ({source, views, active, mode} = previousPicture);
    previousPicture = null;
    displaySource(source);
    render('已恢复上一步照片及对应的裁切标记。');
  });
  listen(item('cancel'), 'click', close);
  listen(item('apply'), 'click', () => {
    try {
      const images = {};
      for (const key of KEYS) {
        const placement = calibrated(key);
        if (!placement) throw new Error(`请先完成${VIEW_NAMES[key]}的校准。`);
        const {x, y, w, h} = views[key].crop;
        const factor = Math.min(1, 850 / Math.max(w, h));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * factor));
        canvas.height = Math.max(1, Math.round(h * factor));
        canvas.getContext('2d').drawImage(source, x, y, w, h, 0, 0, canvas.width, canvas.height);
        const {u, v, w:width, h:height} = placement;
        images[key] = {data: canvas.toDataURL('image/jpeg', .89), u, v, w: width, h: height, opacity: .58, useMask: false, mask: null};
      }
      onApply(images);
      close();
    } catch (error) { toast(error.message); }
  });
  return {open, dispose: () => { abort.abort(); close(); }};
}
