import * as THREE from './vendor/three.module.js';
import {ModelViewer, makeGeometry, projectionSVG} from './engine.js?v=20261130-learning-v21-r2';
import {
  alignedPosition, assemblyInterference, assemblyModel, assemblyPart, axisAtPoint, coaxialPlacement,
  compareModelViews, cutFeature, inspectCutter, machiningRecipe, machiningStep, partAxes, replayMachining, sampleSketch, sketchShape
} from './workshop-modeling-core.js?v=20261202-v29';

const directions = [
  ['+Z 顶面', [0,0,1], 'top'], ['+Y 前面', [0,1,0], 'front'], ['+X 左面', [1,0,0], 'left'],
  ['−Z 底面', [0,0,-1]], ['−Y 后面', [0,-1,0]], ['−X 右面', [-1,0,0]]
];
const categories = [
  ['machine', '开孔开槽'], ['sketch', '草图成形'], ['assembly', '零件装配'], ['compare', '割补对照']
];
const rounded = n => Number(n.toFixed(3));
const escape = value => String(value).replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[c]);
const numeric = (id, name, value, min = 0, max = 30, step = .05) =>
  '<label>' + name + '<input data-number="' + id + '" type="number" min="' + min + '" max="' + max
  + '" step="' + step + '" value="' + value + '"></label>';
const displayDecimal = value => Number(value.toPrecision(12));
function millimeterControls(context) {
  const candidate = context.getUnitScale?.();
  const unit = Number.isFinite(candidate) && candidate > 0 ? candidate : 1;
  const display = value => displayDecimal(value*unit);
  const read = value => Number(value)/unit;
  const field = (id,label,value,min = 0,max = 50) => numeric(id,label+'（mm）',display(value),display(min),display(max),'any');
  return {unit,display,read,field};
}

function projectDrawing(context, model) {
  return projectionSVG(context.projectModel?.(model) ?? model,{guides:false});
}
const viewButtons = '<div class="wk-toolbar wk-model-cameras">' + [
  ['iso','立体'], ['front','主视'], ['top','俯视'], ['left','左视']
].map(([key, name]) => '<button type="button" data-camera="' + key + '">' + name + '</button>').join('') + '</div>';

const arcProfile = {
  start:[1,1], segments:[{end:[4,1]}, {end:[4,2.5]}, {via:[2.5,4],end:[1,2.5]}, {end:[1,1]}]
};
const shaftProfile = {
  start:[0,0], segments:[{end:[1.5,0]}, {end:[1.5,1.5]}, {end:[1,1.5]}, {end:[1,3.75]}, {end:[0,3.75]}, {end:[0,0]}]
};

function preview(host, model, {onPick} = {}) {
  let viewer;
  let marker;
  let overlay;
  let activeModel = model;
  const abort = new AbortController();
  const cameraHost = host.parentElement;
  try { viewer = new ModelViewer(host, model); }
  catch {
    host.classList.add('wk-model-static');
    host.innerHTML = projectionSVG(model, {guides:false});
  }
  const canvas = viewer?.renderer.domElement;
  function fitDepth() {
    if (!viewer) return;
    viewer.camera.far = Math.max(100,viewer.size*10);
    viewer.camera.updateProjectionMatrix();
  }
  fitDepth();
  if (viewer && onPick) {
    let down;
    canvas.addEventListener('pointerdown', e => {
      if (e.button === 0) down = [e.clientX, e.clientY];
    }, {signal:abort.signal});
    canvas.addEventListener('pointerup', e => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
      down = null;
      const rect = canvas.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera({x:(e.clientX - rect.left) / rect.width * 2 - 1,
        y:1 - (e.clientY - rect.top) / rect.height * 2}, viewer.camera);
      viewer.mesh.updateMatrixWorld(true);
      const hit = ray.intersectObject(viewer.mesh)[0];
      if (!hit?.face) return;
      const normal = hit.face.normal.clone();
      if (normal.dot(ray.ray.direction) > 0) normal.negate();
      const surface = viewer.mesh.geometry.userData.surfaces?.[hit.faceIndex];
      onPick({point:viewer.mesh.worldToLocal(hit.point).toArray(), normal:normal.toArray(), surface});
    }, {signal:abort.signal});
  }
  cameraHost.querySelectorAll('[data-camera]').forEach(btn => {
    btn.addEventListener('click', () => viewer?.view(btn.dataset.camera), {signal:abort.signal});
  });
  function styledModel() {
    if (viewer && activeModel.geometry?.getAttribute('color')) {
      viewer.mesh.material.vertexColors = true;
      viewer.mesh.material.color.set(0xffffff);
      viewer.mesh.material.needsUpdate = true;
    }
  }
  styledModel();
  function placeMarker(selection) {
    marker = selection;
    if (viewer && marker) {
      const [x, y, z] = marker.point;
      viewer.point({x, y, z});
    } else viewer?.point(null);
  }
  function clearOverlay() {
    if (!overlay) return;
    viewer.scene.remove(overlay);
    for (const child of overlay.children) { child.geometry.dispose(); child.material.dispose(); }
    overlay = null;
  }
  return {
    setModel(next, keepAngle = false) {
      clearOverlay();
      if (viewer) {
        const aim = viewer.camera.position.clone().sub(viewer.controls.target).normalize();
        const up = viewer.camera.up.clone();
        const zoom = viewer.camera.zoom;
        viewer.setModel(next);
        fitDepth();
        if (keepAngle && aim.lengthSq()) {
          viewer.camera.up.copy(up);
          viewer.camera.position.copy(viewer.controls.target).addScaledVector(aim, viewer.size * 4);
          viewer.camera.zoom = zoom;
          viewer.controls.update();
        }
        viewer.resize();
        placeMarker(marker);
      } else host.innerHTML = projectionSVG(next, {guides:false});
      activeModel = next;
      styledModel();
    },
    setView(view) { viewer?.view(view); },
    face(normal) {
      if (!viewer) return;
      const [x,y,z] = normal;
      const target = viewer.controls.target;
      viewer.camera.up.set(0, Math.abs(z), 1 - Math.abs(z));
      viewer.camera.position.copy(target).addScaledVector(new THREE.Vector3(x,y,z), viewer.size * 4);
      viewer.controls.update();
    },
    showPoint: placeMarker,
    showOverlay(entries) {
      clearOverlay();
      if (!viewer) {
        entries.forEach(({geometry}) => geometry?.dispose());
        return;
      }
      if (!entries.length) return;
      overlay = new THREE.Group();
      overlay.position.copy(viewer.mesh.position);
      for (const entry of entries) {
        const {kind,color,opacity = 1} = entry;
        const geometry = entry.geometry ?? new THREE.BufferGeometry().setFromPoints(entry.points.map(p => new THREE.Vector3(...p)));
        const style = {color, opacity, transparent:true, depthWrite:false, depthTest:false};
        let child;
        if (kind === 'line') child = new THREE.Line(geometry,new THREE.LineBasicMaterial(style));
        else if (kind === 'points') child = new THREE.Points(geometry,new THREE.PointsMaterial({...style,size:7,sizeAttenuation:false}));
        else child = new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({...style,side:THREE.FrontSide}));
        child.renderOrder = kind === 'points' ? 8 : kind === 'line' ? 7 : 6;
        overlay.add(child);
      }
      viewer.scene.add(overlay);
    },
    dispose() {
      abort.abort();
      if (viewer) {
        clearOverlay();
        viewer.dispose();
        viewer.renderer.forceContextLoss();
      }
    }
  };
}

function suggestedPoint(model, direction) {
  const geometry = makeGeometry(model);
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox;
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const normal = new THREE.Vector3(...direction);
  const axis = direction.findIndex(n => n !== 0);
  const offAxes = [0,1,2].filter(i => i !== axis);
  const mat = new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
  const mesh = new THREE.Mesh(geometry, mat);
  const ray = new THREE.Raycaster();
  try {
    for (const [u,v] of [[0,0],[-.24,.24],[.24,-.24],[.24,.24],[-.24,-.24]]) {
      const origin = center.clone().addScaledVector(normal, size.length() + 1);
      origin.setComponent(offAxes[0], origin.getComponent(offAxes[0]) + u * size.getComponent(offAxes[0]));
      origin.setComponent(offAxes[1], origin.getComponent(offAxes[1]) + v * size.getComponent(offAxes[1]));
      ray.set(origin, normal.clone().negate());
      const hit = ray.intersectObject(mesh)[0];
      if (hit?.face) {
        const faceNormal = hit.face.normal.clone();
        if (faceNormal.dot(normal) < 0) faceNormal.negate();
        return {point:hit.point.toArray(), normal:faceNormal.toArray()};
      }
    }
    return {point:center.addScaledVector(normal, size.getComponent(axis) / 2).toArray(), normal:direction};
  } finally { geometry.dispose(); mat.dispose(); }
}

const machiningNames = {blind:'盲孔',through:'通孔',counterbore:'阶梯沉孔',countersink:'锥形沉孔',slot:'矩形槽'};

function anchorSnapshot(data) {
  if (!data) throw new Error('当前模型暂时无法作为加工原料保存。');
  const {workshopMachining,...snapshot} = data;
  return snapshot;
}

function machiningHistory(context, model, draft) {
  const saved = model.workshopMachining;
  if (saved?.version === 1 && saved.base && Array.isArray(saved.steps)) return saved;
  const existing = draft.operations ?? [];
  const last = existing.at(-1);
  const legacy = last?.outputId === model.id ? existing : [];
  if (legacy.length && draft.last?.afterId === model.id) {
    const original = draft.last.before ?? context.unpackModel?.(draft.last.snapshot);
    if (original) {
      try {
        const {inputId, outputId, ...recipe} = last;
        return {version:1,base:anchorSnapshot(draft.last.snapshot ?? packOnce(original,context.packModel)),
          steps:[machiningStep(original,recipe)],legacy:legacy.slice(0,-1)};
      } finally {
        if (original !== draft.last.before) original.geometry?.dispose();
      }
    }
  }
  return {version:1,base:null,steps:[],legacy};
}

function machine(root, context, accept, openComparison, draft, saveDraft) {
  const units = millimeterControls(context);
  root.innerHTML = '<div class="wk-grid wk-model-layout"><section class="wk-panel wk-model-form">'
    + '<h3>选择加工面</h3><p class="wk-note">先选方向或点立体表面。红点是刀具落点，加工沿该面的垂直方向进入实体。</p>'
    + '<div class="wk-toolbar wk-model-directions">' + directions.map(([label], i) =>
      '<button type="button" data-face="' + i + '">' + label + '</button>').join('') + '</div>'
    + '<div class="wk-model-fields">' + ['X','Y','Z'].map((axis, i) => units.field('p'+i, axis+' 坐标', 0, -30, 30)).join('') + '</div>'
    + '<h3>设置刀具</h3><label>加工类型<select data-machine-type>'
    + '<option value="blind">盲孔</option><option value="through">通孔</option>'
    + '<option value="counterbore">阶梯沉孔</option><option value="countersink">锥形沉孔</option><option value="slot">矩形槽</option>'
    + '</select></label><div class="wk-model-fields" data-machine-fields></div>'
    + '<p class="wk-machine-editing" data-machine-editing hidden></p>'
    + '<div class="wk-toolbar"><button class="primary" type="button" data-machine-apply>应用加工</button>'
    + '<button type="button" data-machine-undo disabled>撤销本次加工</button>'
    + '<button type="button" data-machine-cancel-edit hidden>取消编辑</button>'
    + '<button type="button" data-machine-compare hidden>查看前后对照</button></div>'
    + '<p class="wk-machine-warning" data-machine-warning aria-live="polite" hidden></p>'
    + '<div class="wk-machine-warning" data-machine-failure hidden><p data-machine-failure-text role="alert"></p>'
    + '<button type="button" data-machine-correct>修改受影响的步骤</button></div>'
    + '<details class="wk-machining-log"><summary>加工记录 <output data-machine-count>0</output></summary>'
    + '<ol data-machine-log></ol></details>'
    + '<p class="wk-note" data-machine-status role="status"></p></section>'
    + '<section class="wk-panel wk-model-result"><h3 data-machine-heading>加工预览与三视图</h3>' + viewButtons
    + '<p class="wk-note">浅蓝显示加工范围，橙线显示预定孔底或槽底，红点标出可能贯通的位置。</p>'
    + '<div class="wk-canvas wk-model-preview" data-machine-preview></div><div data-machine-projections class="wk-model-projections"></div></section></div>';
  const pick = selector => root.querySelector(selector);
  const number = name => units.read(pick('[data-number="' + name + '"]').value);
  const abort = new AbortController();
  const listen = (target, event, handler) => target.addEventListener(event, handler, {signal:abort.signal});
  let model = context.getModel();
  let history = machiningHistory(context,model,draft);
  let shownModel = model;
  let editing = null;
  let failure = null;
  const restored = draft.recipe?.modelId === model.id ? draft.recipe : null;
  let selection = restored?.selection ? structuredClone(restored.selection) : suggestedPoint(model, directions[0][1]);
  let currentFace = restored?.currentFace ?? 0;
  const defaults = {diameter:1, width:.6, length:1.5, depth:.65, counterDiameter:1.5, counterDepth:.35, angle:0};
  const settings = {...defaults,...draft.recipe?.settings};
  const typeSelect = pick('[data-machine-type]');
  let pendingPreview = null;
  if (['blind','through','counterbore','countersink','slot'].includes(draft.recipe?.type)) {
    typeSelect.value = draft.recipe.type;
  }
  const graphic = preview(pick('[data-machine-preview]'), model, {onPick({point, normal}) {
    currentFace = -1;
    selection = {point, normal};
    paintPoint();
  }});
  function saveRecipe() {
    if (editing) return;
    draft.recipe = {modelId:model.id,selection:structuredClone(selection),currentFace,type:typeSelect.value,settings:{...settings}};
    saveDraft();
  }
  function currentRecipe() {
    const point = [0,1,2].map(i => {
      const input = pick('[data-number="p' + i + '"]');
      if (input.value === '' || !input.checkValidity()) throw new Error('请输入有效的落点坐标。');
      return number('p' + i);
    });
    const values = {...settings};
    for (const input of pick('[data-machine-fields]').querySelectorAll('input')) {
      if (input.value === '') throw new Error('请填写刀具尺寸。');
      const key = input.dataset.number;
      values[key] = key === 'angle' ? Number(input.value) : units.read(input.value);
    }
    return {...values,type:typeSelect.value,point,normal:[...selection.normal]};
  }
  function drawCutter() {
    const warning = pick('[data-machine-warning]');
    try {
      const {geometries,bottom,exits} = inspectCutter(shownModel,currentRecipe());
      graphic.showOverlay([
        ...geometries.map(geometry => ({geometry,color:0x117ca0,opacity:.32})),
        ...(bottom.length ? [{kind:'line',points:bottom,color:0xae650e}] : []),
        ...(exits.length ? [{kind:'points',points:exits,color:0xc52c31}] : [])
      ]);
      const text = exits.length ? '盲孔有打穿风险。红点标出了与其他表面相通的位置，可缩短深度或移动落点。' : '';
      warning.hidden = !text;
      warning.textContent = text;
    } catch (error) {
      graphic.showOverlay([]);
      warning.hidden = false;
      warning.textContent = error.message;
    }
  }
  function queuePreview() {
    clearTimeout(pendingPreview);
    pendingPreview = setTimeout(drawCutter,65);
  }
  const stepNumber = index => (history.legacy?.length ?? 0)+index+1;
  const status = message => { pick('[data-machine-status]').textContent = message; };

  function paintHistory() {
    pick('[data-machine-undo]').disabled = !!editing || draft.last?.afterId !== model.id;
    const legacy = history.legacy ?? [];
    const operations = [...legacy,...(editing?.steps ?? history.steps)];
    pick('[data-machine-count]').value = operations.length;
    pick('[data-machine-log]').replaceChildren(...operations.map((recipe,row) => {
      const item = document.createElement('li');
      const size = recipe.type === 'slot' ? `${units.display(recipe.length)} × ${units.display(recipe.width)} mm` : `Ø${units.display(recipe.diameter)} mm`;
      const depth = ['blind','slot'].includes(recipe.type) ? `，深 ${units.display(recipe.depth)} mm` : '';
      const text = document.createElement('span');
      text.textContent = `${machiningNames[recipe.type] ?? '加工'} ${size}${depth}`;
      item.append(text);
      if (row >= legacy.length) {
        const index = row-legacy.length;
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.machineEdit = String(index);
        button.textContent = `编辑第 ${row+1} 步`;
        button.setAttribute('aria-pressed',String(editing?.index === index));
        item.append(button);
      } else {
        const carried = document.createElement('small');
        carried.textContent = '已保存在原料中';
        item.append(carried);
      }
      return item;
    }));
  }

  function paintEditor() {
    const heading = pick('[data-machine-editing]');
    heading.hidden = !editing;
    heading.textContent = editing ? `正在编辑第 ${stepNumber(editing.index)} 步。立体已回到这一步开始前。` : '';
    pick('[data-machine-heading]').textContent = editing ? '当前步骤的加工前原料' : '加工预览与三视图';
    pick('[data-machine-apply]').textContent = editing ? '重新计算后续加工' : '应用加工';
    pick('[data-machine-cancel-edit]').hidden = !editing;
    const errorBox = pick('[data-machine-failure]');
    errorBox.hidden = !failure;
    if (failure) {
      const number = stepNumber(failure.index);
      const name = machiningNames[editing.steps[failure.index]?.type] ?? '加工';
      pick('[data-machine-failure-text]').textContent = `第 ${number} 步（${name}）无法重算。${failure.message} 已保留原来的加工结果。`;
      pick('[data-machine-correct]').textContent = `调整第 ${number} 步`;
    }
    paintHistory();
  }

  function displayModel(next) {
    graphic.setModel(next,true);
    if (shownModel !== model && shownModel !== next) shownModel.geometry?.dispose();
    shownModel = next;
  }

  function replay(steps) {
    const base = context.unpackModel?.(history.base);
    if (!base) throw new Error('当前加工记录的原料无法读取。');
    const result = replayMachining(base,steps);
    if (result.model !== base) base.geometry?.dispose();
    return result;
  }

  function editStep(index, steps = editing?.steps ?? history.steps) {
    if (!steps[index]) return;
    try {
      const prefix = replay(steps.slice(0,index));
      if (prefix.failure) {
        prefix.model.geometry?.dispose();
        throw new Error(`请先调整第 ${stepNumber(prefix.failure.index)} 步。${prefix.failure.message}`);
      }
      const recipe = machiningRecipe(prefix.model,steps[index]);
      const earliest = Math.min(editing?.earliest ?? index,index);
      displayModel(prefix.model);
      editing = {index,steps,earliest};
      failure = null;
      currentFace = -1;
      selection = {point:[...recipe.point],normal:[...recipe.normal]};
      typeSelect.value = recipe.type;
      for (const key of Object.keys(defaults)) settings[key] = recipe[key] ?? defaults[key];
      paintFields();
      paintPoint();
      paintProjection();
      paintEditor();
      pick('[data-machine-fields] input')?.focus();
    } catch (error) { status(error.message); }
  }

  function cancelEdit() {
    editing = failure = null;
    displayModel(model);
    const previous = draft.recipe;
    if (previous?.modelId === model.id) {
      currentFace = previous.currentFace;
      selection = structuredClone(previous.selection);
      typeSelect.value = previous.type;
      for (const key of Object.keys(defaults)) settings[key] = previous.settings?.[key] ?? defaults[key];
    } else {
      currentFace = 0;
      selection = suggestedPoint(model,directions[0][1]);
    }
    paintFields();
    paintPoint();
    paintProjection();
    paintEditor();
    status('已结束编辑，当前加工结果已恢复。');
  }

  function paintPoint() {
    selection.point.forEach((n,i) => { pick('[data-number="p' + i + '"]').value = units.display(n); });
    root.querySelectorAll('[data-face]').forEach(button => button.setAttribute('aria-pressed',
      Number(button.dataset.face) === currentFace));
    graphic.showPoint(selection);
    status('加工方向 ' + selection.normal.map(n => rounded(-n)).join('，'));
    queuePreview();
    saveRecipe();
  }
  function paintProjection() {
    pick('[data-machine-projections]').innerHTML = projectDrawing(context,shownModel);
  }
  function paintFields() {
    const type = typeSelect.value;
    let fields = type === 'slot'
      ? units.field('length', '槽长', settings.length) + units.field('width', '槽宽', settings.width)
        + numeric('angle', '平面转角（°）', settings.angle, -180, 180, 1)
      : units.field('diameter', '孔直径', settings.diameter);
    if (type === 'blind' || type === 'slot') fields += units.field('depth', '深度', settings.depth);
    if (type === 'counterbore' || type === 'countersink') {
      fields += units.field('counterDiameter', '沉孔直径', settings.counterDiameter)
        + units.field('counterDepth', '沉孔深度', settings.counterDepth);
    }
    pick('[data-machine-fields]').innerHTML = fields;
    queuePreview();
  }
  root.querySelectorAll('[data-face]').forEach(button => listen(button, 'click', () => {
    currentFace = Number(button.dataset.face);
    const [, axis, view] = directions[currentFace];
    selection = suggestedPoint(shownModel, axis);
    if (view) graphic.setView(view);
    else graphic.face(axis);
    paintPoint();
  }));
  for (let i = 0; i < 3; i++) {
    const input = pick('[data-number="p' + i + '"]');
    listen(input, 'input', () => {
      if (input.value && input.checkValidity()) {
        selection.point[i] = number('p' + i);
        graphic.showPoint(selection);
      }
      queuePreview();
    });
    listen(input, 'change', saveRecipe);
  }
  listen(pick('[data-machine-fields]'), 'input', event => {
    const key = event.target.dataset.number;
    if (key && event.target.value !== '') settings[key] = key === 'angle' ? Number(event.target.value) : units.read(event.target.value);
    queuePreview();
  });
  listen(pick('[data-machine-fields]'), 'change', saveRecipe);
  listen(typeSelect, 'change', () => { paintFields(); saveRecipe(); });
  listen(pick('[data-machine-compare]'), 'click', openComparison);
  listen(pick('[data-machine-log]'),'click',event => {
    const button = event.target.closest('[data-machine-edit]');
    if (button) editStep(Number(button.dataset.machineEdit));
  });
  listen(pick('[data-machine-cancel-edit]'),'click',cancelEdit);
  listen(pick('[data-machine-correct]'),'click',() => { if (failure) editStep(failure.index,editing.steps); });
  listen(pick('[data-machine-undo]'), 'click', () => {
    if (editing || draft.last?.afterId !== model.id) return;
    try {
      const previous = draft.last.before ?? context.unpackModel?.(draft.last.snapshot);
      if (!previous) throw new Error('这次加工的原模型无法恢复。');
      const recipe = draft.last.modern ? draft.last.recipe : draft.operations?.at(-1);
      accept(model,previous);
      if (!draft.last.modern) draft.operations?.pop();
      draft.last = null;
      displayModel(previous);
      model = previous;
      history = machiningHistory(context,model,draft);
      if (recipe) {
        currentFace = -1;
        selection = {point:[...recipe.point],normal:[...recipe.normal]};
      } else {
        currentFace = Math.max(0,currentFace);
        selection = suggestedPoint(model,directions[currentFace][1]);
      }
      paintPoint();
      paintProjection();
      paintEditor();
      pick('[data-machine-status]').textContent = '已撤销本次加工，恢复到加工前的立体和三视图。';
    } catch (error) { pick('[data-machine-status]').textContent = error.message; }
  });
  function commit(next,nextHistory,recipe,message) {
    const before = model;
    next.workshopMachining = nextHistory;
    accept(before,next);
    draft.last = {afterId:next.id,before,modern:true,recipe};
    displayModel(next);
    model = next;
    history = nextHistory;
    editing = failure = null;
    currentFace = Math.max(0,currentFace);
    selection = suggestedPoint(model,directions[currentFace][1]);
    paintPoint();
    paintProjection();
    paintEditor();
    pick('[data-machine-compare]').hidden = false;
    status(message);
  }

  listen(pick('[data-machine-apply]'), 'click', () => {
    try {
      const recipe = {...currentRecipe(),featureId:editing?.steps[editing.index]?.featureId ?? crypto.randomUUID()};
      if (!editing) {
        const base = history.base ?? anchorSnapshot(packOnce(model,context.packModel));
        const next = cutFeature(model,recipe);
        const step = machiningStep(model,recipe,next.workshopRemovedVolume);
        commit(next,{...history,base,steps:[...history.steps,step]},recipe,'加工完成。可以继续加工，或在加工记录中回改任一步。');
        return;
      }
      const steps = [...editing.steps];
      steps[editing.index] = machiningStep(shownModel,recipe,steps[editing.index].removedVolume);
      const result = replay(steps);
      if (result.failure) {
        result.model.geometry?.dispose();
        editing.steps = steps;
        failure = result.failure;
        paintEditor();
        pick('[data-machine-correct]').focus();
        return;
      }
      const affected = result.changed.filter(index => index > editing.earliest).map(stepNumber);
      const summary = affected.length ? `第 ${affected.join('、')} 步的切除量发生变化。` : '后续加工均可执行。';
      commit(result.model,{...history,steps:result.applied},null,`已按顺序重算 ${steps.length} 个步骤。${summary}`);
    } catch (error) { status(error.message); }
  });
  paintFields();
  paintPoint();
  paintProjection();
  paintEditor();
  return () => {
    clearTimeout(pendingPreview);
    abort.abort();
    graphic.dispose();
    if (shownModel !== model) shownModel.geometry?.dispose();
  };
}

const board = {width:420, height:328, x:44, y:292, scale:40};
function sketchPicture(state, span, isRevolve, display) {
  const {width, height, x, y, scale} = board;
  const s = scale * 6 / span;
  const at = ([u,v]) => [x + u*s, y - v*s];
  let marks = '';
  for (let v = 0; v <= span; v++) {
    const [cx, cy] = at([v,v]);
    marks += '<text x="' + cx + '" y="' + (y+18) + '" text-anchor="middle">' + display(v) + '</text>'
      + '<text x="' + (x-9) + '" y="' + (cy+4) + '" text-anchor="end">' + display(v) + '</text>';
  }
  const points = sampleSketch(state);
  const path = points.map((p, i) => (i === 0 ? 'M' : 'L') + at(p).map(rounded).join(' ')).join(' ');
  const nodes = [state.start, ...state.segments.map(seg => seg.end)].filter(Boolean);
  const dots = nodes.map(p => {
    const [u,v] = at(p);
    return '<circle cx="' + u + '" cy="' + v + '" r="4" fill="#2c675a"/>';
  }).join('');
  const via = state.via
    ? '<circle cx="' + at(state.via)[0] + '" cy="' + at(state.via)[1] + '" r="5" fill="#ac5a2c"/>' : '';
  return '<svg class="wk-sketch-board" viewBox="0 0 ' + width + ' ' + height
    + '" role="img" aria-label="草图网格，可点击放置节点">'
    + '<defs><pattern id="wk-sketch-grid" width="' + s + '" height="' + s
    + '" patternUnits="userSpaceOnUse" x="' + x + '" y="' + (y - s*span)
    + '"><path d="M' + s + ' 0H0V' + s + '" fill="none" stroke="#cfdfd8" stroke-width="1"/></pattern></defs>'
    + '<rect x="' + x + '" y="' + (y-s*span) + '" width="' + s*span + '" height="' + s*span
    + '" stroke="#a1b8af" fill="url(#wk-sketch-grid)"/><g fill="#466859" font-size="12">' + marks
    + '<text x="' + (x+s*span+11) + '" y="' + (y+4) + '">' + (isRevolve ? '半径' : '横向') + '（mm）</text>'
    + '<text x="' + x + '" y="' + (y-s*span-12) + '">' + (isRevolve ? '高度' : '纵向') + '（mm）</text></g>'
    + (isRevolve ? '<path d="M' + x + ' ' + (y-s*span) + 'V' + y + '" fill="none" stroke="#987e36" stroke-width="2"/>' : '')
    + '<path d="' + path + (state.closed ? 'Z' : '') + '" fill="' + (state.closed ? '#c4e2d4' : 'none')
    + '" fill-opacity=".77" stroke="#276850" stroke-width="2"/>' + dots + via + '</svg>';
}

function sketch(root, context, accept, openComparison, draft, saveDraft) {
  const units = millimeterControls(context);
  const span = 6;
  root.innerHTML = '<div class="wk-grid wk-model-layout"><section class="wk-panel wk-model-form">'
    + '<h3>绘制闭合轮廓</h3><div class="wk-toolbar">'
    + '<button type="button" data-stroke="line" aria-pressed="true">直线</button>'
    + '<button type="button" data-stroke="arc" aria-pressed="false">三点圆弧</button>'
    + '<button type="button" data-sketch-end>闭合草图</button><button type="button" data-sketch-undo>撤销一点</button>'
    + '<button type="button" data-sketch-clear>清空</button></div><div data-board></div>'
    + '<p class="wk-note" data-sketch-guide aria-live="polite"></p><div class="wk-model-fields">'
    + units.field('x', '横向坐标', 0, 0, span) + units.field('y', '纵向坐标', 0, 0, span)
    + '<button type="button" data-sketch-point>加入这一点</button></div><div class="wk-toolbar">'
    + '<button type="button" data-sketch-example="arc">圆弧轮廓示例</button>'
    + '<button type="button" data-sketch-example="shaft">阶梯轴轮廓示例</button></div></section>'
    + '<section class="wk-panel wk-model-form wk-model-result"><h3>生成立体</h3>'
    + '<div class="wk-model-fields"><label>成形方式<select data-sketch-method><option value="extrude">拉伸</option>'
    + '<option value="revolve">绕竖轴旋转 360°</option></select></label>'
    + '<label>如何应用<select data-sketch-action><option value="new">生成独立形体</option>'
    + '<option value="add">在当前模型上补体</option><option value="cut">从当前模型挖除</option></select></label>'
    + '<label data-when-extrude>草图所在面<select data-sketch-plane><option value="xy">XY（沿 +Z）</option>'
    + '<option value="xz">XZ（沿 +Y）</option><option value="yz">YZ（沿 +X）</option></select></label>'
    + '<div data-when-extrude>' + units.field('depth','拉伸长度',1) + '</div>'
    + units.field('offset','沿轴起点',0,-30,30) + '</div><div class="wk-toolbar">'
    + '<button class="primary" type="button" data-sketch-apply>应用草图</button>'
    + '<button type="button" data-sketch-compare hidden>查看前后对照</button></div><p class="wk-note" data-sketch-status role="status"></p>'
    + viewButtons + '<div class="wk-canvas wk-model-preview" data-sketch-preview></div></section></div>';
  const pick = selector => root.querySelector(selector);
  const abort = new AbortController();
  const listen = (target, event, handler) => target.addEventListener(event, handler, {signal:abort.signal});
  const method = pick('[data-sketch-method]');
  method.value = draft.method ?? 'extrude';
  if (['new','add','cut'].includes(draft.action)) pick('[data-sketch-action]').value = draft.action;
  if (['xy','xz','yz'].includes(draft.plane)) pick('[data-sketch-plane]').value = draft.plane;
  for (const key of ['depth','offset']) {
    if (Number.isFinite(draft[key])) pick('[data-number="'+key+'"]').value = units.display(draft[key]);
  }
  let stroke = 'line';
  let state = draft.state ?? {start:null, segments:[], via:null, closed:false};
  let model = context.getModel();
  const graphic = preview(pick('[data-sketch-preview]'), model);
  function update() {
    pick('[data-board]').innerHTML = sketchPicture(state, span, method.value === 'revolve',units.display);
    pick('[data-sketch-guide]').textContent = state.closed ? '轮廓已经闭合，可以生成立体。'
      : !state.start ? '从网格上点一个起点。'
      : stroke === 'arc' && state.via ? '再点圆弧的终点。'
      : stroke === 'arc' ? '点圆弧途经的一点，再点终点。'
      : '依次添加直线端点，最后点起点或「闭合草图」。';
    root.querySelectorAll('[data-when-extrude]').forEach(el => { el.hidden = method.value !== 'extrude'; });
    root.querySelectorAll('[data-stroke]').forEach(el => el.setAttribute('aria-pressed', String(stroke === el.dataset.stroke)));
    draft.state = state;
    draft.method = method.value;
    saveDraft();
  }
  const report = text => { pick('[data-sketch-status]').textContent = text; };
  function addPoint(point) {
    if (state.closed) return report('草图已闭合，撤销一步或清空后可以继续画。');
    if (point.some(n => !Number.isFinite(n) || n < 0 || n > span)) return report(`请在 0–${units.display(span)} mm 的草图范围内放置节点。`);
    if (!state.start) state.start = point;
    else if (stroke === 'arc' && !state.via) state.via = point;
    else {
      const seg = {end:point, via:state.via};
      const trial = {...state, segments:[...state.segments, seg]};
      try { sampleSketch(trial); }
      catch (error) { return report(error.message); }
      state = trial;
      state.via = null;
      state.closed = point.every((n,i) => n === state.start[i]);
    }
    report('');
    update();
  }
  listen(pick('[data-board]'), 'click', event => {
    const svg = pick('[data-board] svg');
    if (!svg?.getScreenCTM()) return;
    const p = svg.createSVGPoint();
    p.x = event.clientX;
    p.y = event.clientY;
    const mouse = p.matrixTransform(svg.getScreenCTM().inverse());
    const snap = n => Math.round(n * 4) / 4;
    addPoint([snap((mouse.x - board.x) / board.scale), snap((board.y - mouse.y) / board.scale)]);
  });
  listen(pick('[data-sketch-point]'), 'click', () => {
    const x = pick('[data-number="x"]').value, y = pick('[data-number="y"]').value;
    if (x === '' || y === '') return report('请填写横向和纵向坐标。');
    addPoint([units.read(x),units.read(y)]);
  });
  root.querySelectorAll('[data-stroke]').forEach(e => listen(e, 'click', () => {
    stroke = e.dataset.stroke;
    state.via = null;
    update();
  }));
  root.querySelectorAll('[data-sketch-example]').forEach(e => listen(e, 'click', () => {
    const shaft = e.dataset.sketchExample === 'shaft';
    state = {...structuredClone(shaft ? shaftProfile : arcProfile), via:null, closed:true};
    method.value = shaft ? 'revolve' : 'extrude';
    report('');
    update();
  }));
  listen(method, 'change', update);
  listen(pick('[data-sketch-clear]'), 'click', () => {
    state = {start:null, segments:[], via:null, closed:false};
    report('');
    update();
  });
  listen(pick('[data-sketch-undo]'), 'click', () => {
    if (state.via) state.via = null;
    else if (state.closed && !state.segments.at(-1)?.end.every((n,i) => n === state.start[i])) state.closed = false;
    else if (state.segments.length) { state.segments.pop(); state.closed = false; }
    else state.start = null;
    report('');
    update();
  });
  listen(pick('[data-sketch-end]'), 'click', () => {
    if (state.via) return report('请先补上圆弧的终点。');
    if (sampleSketch(state).length < 3) return report('需要围住一块有面积的区域。');
    state.closed = true;
    report('');
    update();
  });
  listen(pick('[data-sketch-compare]'), 'click', openComparison);
  for (const [key,selector] of Object.entries({action:'[data-sketch-action]',plane:'[data-sketch-plane]',
    depth:'[data-number="depth"]',offset:'[data-number="offset"]'})) {
    listen(pick(selector),'change',event => {
      draft[key] = event.target.type === 'number' ? units.read(event.target.value) : event.target.value;
      saveDraft();
    });
  }
  listen(pick('[data-sketch-apply]'), 'click', () => {
    try {
      if (!state.closed) throw new Error('请先闭合草图。');
      const action = pick('[data-sketch-action]').value;
      const next = sketchShape(state, {
        method:method.value, action, plane:pick('[data-sketch-plane]').value,
        depth:units.read(pick('[data-number="depth"]').value), offset:units.read(pick('[data-number="offset"]').value), base:model
      });
      accept(model, next);
      model = next;
      graphic.setModel(model);
      pick('[data-sketch-compare]').hidden = false;
      report('已生成' + next.name + '。它可以作为当前模型继续开孔、割补或装配。');
    } catch (error) { report(error.message); }
  });
  update();
  return () => { abort.abort(); graphic.dispose(); };
}

function assembly(root, context, accept, draft, saveDraft) {
  const units = millimeterControls(context);
  if (!draft.parts?.length) draft.parts = [assemblyPart(context.getModel())];
  const parts = draft.parts;
  root.innerHTML = '<div class="wk-grid wk-model-layout"><section class="wk-panel wk-model-form">'
    + '<h3>零件列表</h3><div class="wk-model-fields"><label>加入一个模型<select data-assembly-source></select></label>'
    + '<button type="button" data-assembly-add>加入零件</button></div><div class="wk-part-list" data-assembly-list></div>'
    + '<h3>摆放所选零件</h3><div class="wk-model-fields" data-placement></div>'
    + '<div class="wk-model-fields"><label>对齐到<select data-align-target></select></label>'
    + '<label>对齐方式<select data-align-mode><option value="min">边界对齐</option>'
    + '<option value="center">中心对齐</option><option value="neighbor">沿轴紧邻</option></select></label>'
    + '<label>紧邻方向<select data-align-axis><option value="0">X 长</option><option value="1">Y 宽</option>'
    + '<option value="2">Z 高</option></select></label>' + units.field('gap','间距',0)
    + '<button type="button" data-align>对齐所选零件</button></div>'
    + '<h3>孔与轴对齐</h3><p class="wk-note">点选两个零件的孔缘或圆柱面，也可以从下方选择。第一个零件会移动，第二个零件作为基准。</p>'
    + '<button type="button" data-coax-pick aria-pressed="false">在立体上选两条轴</button>'
    + '<div class="wk-model-fields wk-coax-fields"><label>移动零件的孔或轴<select data-coax-source></select></label>'
    + '<label>基准零件的孔或轴<select data-coax-target></select></label>'
    + '<label class="wk-model-check"><input type="checkbox" data-coax-center>轴向中点也对齐</label>'
    + '<button type="button" data-coax-align>同轴对齐</button></div>'
    + '<p class="wk-note" data-assembly-status role="status"></p></section>'
    + '<section class="wk-panel wk-model-form wk-model-result"><h3>装配与分解</h3>'
    + '<div class="wk-model-fields"><label>分解方向<select data-explode-axis>'
    + '<option value="0">沿 X</option><option value="1">沿 Y</option><option value="2">沿 Z</option></select></label>'
    + `<label>分解距离（mm） <output data-distance>0</output><input type="range" min="0" max="${units.display(6)}" step="${units.display(.1)}" value="0" data-explode></label>`
    + '<button type="button" data-explode-play>播放分解</button></div>'
    + '<h3>移开顺序</h3><ol class="wk-explode-order" data-explode-order></ol>'
    + '<p class="wk-note" data-explode-status role="status"></p>'
    + '<label class="wk-model-check"><input type="checkbox" data-highlight-overlaps checked>显示实际重叠区域</label>'
    + '<p class="wk-note" data-overlap-status role="status"></p>'
    + viewButtons + '<div class="wk-canvas wk-model-preview" data-assembly-preview></div>'
    + '<div class="wk-model-projections" data-assembly-projections></div>'
    + '<button type="button" data-assembly-use>用装配状态继续看图</button></section></div>';
  const pick = selector => root.querySelector(selector);
  const abort = new AbortController();
  const listen = (target, event, handler) => target.addEventListener(event, handler, {signal:abort.signal});
  const status = message => { pick('[data-assembly-status]').textContent = message; };
  let selected = Math.max(0, Math.min(parts.length - 1, draft.selected || 0));
  let order = draft.order?.length === parts.length && new Set(draft.order).size === parts.length
    && draft.order.every(i => Number.isInteger(i) && i >= 0 && i < parts.length) ? [...draft.order] : parts.map((_,i) => i);
  draft.order = order;
  let current = assemblyModel(parts);
  const graphic = preview(pick('[data-assembly-preview]'),current,{onPick:pickAxisAt});
  const range = pick('[data-explode]');
  const axis = pick('[data-explode-axis]');
  const sourceAxis = pick('[data-coax-source]');
  const targetAxis = pick('[data-coax-target]');
  const pickButton = pick('[data-coax-pick]');
  axis.value = String(draft.axis ?? 0);
  let timer = null, queued = null;
  let progress = 1, isPaused = false, picking = 0;
  let contacts = {overlaps:[],skipped:0};
  function axisEntry(value) {
    if (!value) return null;
    const [part,index] = value.split('/').map(Number);
    const feature = parts[part] ? partAxes(parts[part])[index] : null;
    return feature ? {part,index,feature} : null;
  }
  function redrawIndicators() {
    const entries = [];
    const assembled = Number(range.value) === 0 || progress === 0;
    const origin = current.workshopFrameOrigin;
    if (assembled && pick('[data-highlight-overlaps]').checked) {
      for (const {geometry} of contacts.overlaps) {
        entries.push({geometry:geometry.clone().translate(...origin.map(value => -value)),color:0xc7384c,opacity:.52});
      }
    }
    if (assembled) {
      for (const [control,color] of [[sourceAxis,0x0c7486],[targetAxis,0xa44d1b]]) {
        const entry = axisEntry(control.value);
        if (!entry) continue;
        const {point,direction,depth} = entry.feature;
        const points = [-1,1].map(sign => point.map((value,i) => value-origin[i]+direction[i]*sign*depth*.65));
        entries.push({kind:'line',points,color});
      }
    }
    graphic.showOverlay(entries);
  }
  function redrawCollisionText() {
    const output = pick('[data-overlap-status]');
    const descriptions = contacts.overlaps.map(({parts:[a,b],volume}) => `${a+1} 号与 ${b+1} 号重叠 ${Number((volume*units.unit**3).toPrecision(5))} mm³`);
    if (contacts.skipped) descriptions.push(`${contacts.skipped} 组复杂零件暂无法可靠检查`);
    output.textContent = parts.length < 2 ? '加入另一个零件后可检查重叠。'
      : descriptions.length ? descriptions.join('。') + '。' : '当前装配没有检测到实体重叠。';
    output.classList.toggle('wk-overlap-warning',!!contacts.overlaps.length);
  }
  function recomputeCollision() {
    contacts.overlaps.forEach(({geometry}) => geometry.dispose());
    contacts = assemblyInterference(parts);
    redrawCollisionText();
    redrawIndicators();
  }
  function updateAxisButtons() {
    const first = axisEntry(sourceAxis.value), second = axisEntry(targetAxis.value);
    pick('[data-coax-align]').disabled = !first || !second || first.part === second.part;
  }
  function paintAxes() {
    const available = parts.flatMap((part,i) => partAxes(part).map((feature,j) => {
      const name = feature.kind === 'hole' ? '孔' : '圆柱轴';
      return {value:`${i}/${j}`,label:`${i+1}. ${part.model.name} · ${name} Ø${units.display(feature.radius*2)} mm`};
    }));
    for (const control of [sourceAxis,targetAxis]) {
      const selectedAxis = control.value;
      control.replaceChildren(new Option(available.length ? '请选择孔或轴' : '当前没有已识别的圆柱孔或轴',''),
        ...available.map(item => new Option(item.label,item.value)));
      control.value = available.some(item => item.value === selectedAxis) ? selectedAxis : '';
    }
    pickButton.disabled = new Set(available.map(item => item.value.split('/')[0])).size < 2;
    updateAxisButtons();
  }
  function exitPicking() {
    picking = 0;
    pickButton.setAttribute('aria-pressed','false');
  }
  function pickAxisAt({point,surface}) {
    if (!picking) return;
    const part = Number.parseInt(surface?.source,10);
    if (!parts[part]) return status('请点选一个可见的零件。');
    const world = point.map((value,index) => value+current.workshopFrameOrigin[index]);
    const index = axisAtPoint(parts[part],world);
    if (index < 0) return status('该位置没有圆柱形孔缘或轴面，请换一个位置。也可从列表选择。');
    const value = `${part}/${index}`;
    if (picking === 1) {
      sourceAxis.value = value;
      picking = 2;
      status('已选移动零件，再点另一个零件的孔缘或圆柱面。');
    } else {
      if (axisEntry(sourceAxis.value)?.part === part) return status('第二条轴要选在另一个零件上。');
      targetAxis.value = value;
      exitPicking();
      status('已选定两条轴，可以点击「同轴对齐」。');
    }
    updateAxisButtons();
    redrawIndicators();
  }
  function paintOrder() {
    pick('[data-explode-order]').innerHTML = order.map((part,index) =>
      `<li><span>${escape(parts[part].model.name)}</span><button type="button" data-order-from="${index}" data-order-step="-1" ${index === 0?'disabled':''} aria-label="提前第 ${part+1} 号零件">提前</button>`
      + `<button type="button" data-order-from="${index}" data-order-step="1" ${index === order.length-1?'disabled':''} aria-label="延后第 ${part+1} 号零件">延后</button></li>`).join('');
  }
  function paintSelectors() {
    const choices = pick('[data-assembly-source]');
    const previous = choices.value;
    choices.replaceChildren(new Option('当前工作台模型', ''));
    for (const item of context.modelOptions()) choices.add(new Option(item.name, item.id));
    choices.value = Array.from(choices.options).some(o => o.value === previous) ? previous : '';
    const targets = pick('[data-align-target]');
    const targetId = targets.value;
    targets.replaceChildren(...parts.map((p,i) => i === selected ? null
      : new Option((i + 1) + '. ' + p.model.name,i)).filter(Boolean));
    if (Array.from(targets.options).some(o => o.value === targetId)) targets.value = targetId;
    pick('[data-align]').disabled = !targets.length;
    pick('[data-assembly-add]').disabled = parts.length >= 6;
    pick('[data-explode-play]').disabled = parts.length < 2;
    range.disabled = parts.length < 2;
  }
  function paintParts() {
    pick('[data-assembly-list]').innerHTML = parts.map((part, i) =>
      '<div class="wk-part"><button type="button" aria-pressed="' + (i === selected)
      + '" data-select-part="' + i + '">' + (i+1) + '. ' + escape(part.model.name) + '</button>'
      + '<button type="button" data-remove-part="' + i + '" aria-label="移除零件 ' + (i+1) + '"'
      + (parts.length < 2 ? ' disabled' : '') + '>移除</button></div>').join('');
    const p = parts[selected];
    pick('[data-placement]').innerHTML =
      ['X','Y','Z'].map((n,i) => units.field('position'+i,n+' 位置',p.position[i],-30,30)).join('')
      + ['X','Y','Z'].map((n,i) => numeric('rotation'+i,'绕 '+n+' 转角（°）',p.rotation[i],-360,360,'any')).join('');
    draft.selected = selected;
    paintSelectors();
    paintAxes();
    paintOrder();
  }
  function refresh(draw = true) {
    try {
      const next = assemblyModel(parts, {explode:units.read(range.value),axis:Number(axis.value),order,progress,includeEdges:draw});
      graphic.setModel(next, true);
      current.geometry.dispose();
      current = next;
      pick('[data-distance]').value = range.value;
      redrawIndicators();
      if (draw) paintDrawing();
      return true;
    } catch (error) { status(error.message); return false; }
  }
  function paintDrawing() {
    pick('[data-assembly-projections]').innerHTML = projectDrawing(context,current);
  }
  function stop(pause = false) {
    if (timer !== null) clearInterval(timer);
    timer = null;
    isPaused = pause;
    pick('[data-explode-play]').textContent = pause ? '继续分解' : '播放分解';
  }
  function resetExplode() {
    stop();
    progress = 1;
    range.value = '0';
    pick('[data-explode-status]').textContent = '';
  }
  function updateAssembly() {
    if (!refresh()) return false;
    recomputeCollision();
    saveDraft();
    return true;
  }
  listen(pick('[data-assembly-add]'), 'click', () => {
    try {
      resetExplode();
      exitPicking();
      const source = pick('[data-assembly-source]').value;
      const model = source === '' ? context.getModel() : context.loadModel(source);
      const part = assemblyPart(model);
      part.position = alignedPosition(part, parts.at(-1), 0, 'neighbor', .25);
      if (part.position.some(n => Math.abs(n) > 30)) throw new Error('零件的摆放超出范围，请先把已有零件移近一点。');
      parts.push(part);
      order.push(parts.length-1);
      if (!updateAssembly()) { parts.pop(); order.pop(); return; }
      selected = parts.length - 1;
      paintParts();
      saveDraft();
      status('零件已加入。可设置位置和转角。');
    } catch (error) { status(error.message); }
  });
  listen(pick('[data-assembly-list]'), 'click', event => {
    const button = event.target.closest('button');
    if (button?.dataset.selectPart !== undefined) {
      selected = Number(button.dataset.selectPart);
      paintParts();
      saveDraft();
    } else if (button?.dataset.removePart !== undefined && parts.length > 1) {
      resetExplode();
      exitPicking();
      sourceAxis.value = targetAxis.value = '';
      const removed = Number(button.dataset.removePart);
      parts.splice(removed,1);
      order = order.filter(i => i !== removed).map(i => i > removed ? i-1 : i);
      draft.order = order;
      selected = Math.min(selected, parts.length - 1);
      paintParts();
      updateAssembly();
      status('已移除零件。');
    }
  });
  listen(pick('[data-placement]'), 'change', event => {
    const {target} = event;
    if (!target?.dataset?.number) return;
    if (target.value === '' || !target.checkValidity()) {
      paintParts();
      return status('请输入有效的位置或转角。');
    }
    const key = target.dataset.number;
    const index = Number(key.at(-1));
    resetExplode();
    const transform = key.slice(0,-1);
    parts[selected][transform][index] = transform === 'position' ? units.read(target.value) : Number(target.value);
    updateAssembly();
  });
  listen(pick('[data-align]'), 'click', () => {
    const target = parts[Number(pick('[data-align-target]').value)];
    if (!target || target === parts[selected]) return;
    const gap = pick('[data-number="gap"]');
    if (gap.value === '' || !gap.checkValidity()) return status('请输入有效的间距。');
    const next = alignedPosition(parts[selected], target, Number(pick('[data-align-axis]').value),
      pick('[data-align-mode]').value, units.read(gap.value));
    if (next.some(n => Math.abs(n) > 30)) return status('对齐后超出摆放范围，请缩小间距。');
    resetExplode();
    parts[selected].position = next;
    paintParts();
    updateAssembly();
    status('已按所选方式对齐。');
  });
  listen(pickButton,'click',() => {
    if (picking) { exitPicking(); status('已结束立体点选。'); return; }
    resetExplode();
    sourceAxis.value = targetAxis.value = '';
    updateAxisButtons();
    refresh();
    picking = 1;
    pickButton.setAttribute('aria-pressed','true');
    status('先点要移动的零件的孔缘或圆柱面。');
  });
  for (const control of [sourceAxis,targetAxis]) listen(control,'change',() => {
    exitPicking();
    updateAxisButtons();
    redrawIndicators();
  });
  listen(pick('[data-coax-align]'),'click',() => {
    const source = axisEntry(sourceAxis.value), target = axisEntry(targetAxis.value);
    if (!source || !target || source.part === target.part) return;
    try {
      const part = parts[source.part];
      const next = coaxialPlacement(part,source.index,parts[target.part],target.index,pick('[data-coax-center]').checked);
      if (next.position.some(n => Math.abs(n) > 30)) throw new Error('同轴对齐后超出摆放范围。');
      resetExplode();
      Object.assign(part,next);
      selected = source.part;
      paintParts();
      updateAssembly();
      status('已完成同轴对齐。可以在右侧查看两条共轴线及重叠区域。');
    } catch (error) { status(error.message); }
  });
  listen(pick('[data-highlight-overlaps]'),'change',redrawIndicators);
  listen(pick('[data-explode-order]'),'click',event => {
    const button = event.target.closest('[data-order-from]');
    if (!button) return;
    const at = Number(button.dataset.orderFrom);
    const next = at + Number(button.dataset.orderStep);
    if (next < 0 || next >= order.length) return;
    resetExplode();
    [order[at],order[next]] = [order[next],order[at]];
    paintOrder();
    refresh();
    saveDraft();
  });
  listen(axis, 'change', () => { draft.axis = Number(axis.value); refresh(); saveDraft(); });
  listen(range, 'input', () => {
    stop();
    exitPicking();
    progress = 1;
    pick('[data-explode-status]').textContent = '';
    if (queued !== null) return;
    queued = requestAnimationFrame(() => { queued = null; refresh(false); });
  });
  listen(range, 'change', () => refresh());
  listen(pick('[data-explode-play]'), 'click', () => {
    if (timer !== null) { stop(true); refresh(); return; }
    exitPicking();
    if (!isPaused) progress = 0;
    if (Number(range.value) === 0) range.value = units.display(3);
    isPaused = false;
    refresh(false);
    pick('[data-explode-play]').textContent = '暂停分解';
    const duration = 570 * order.length;
    const started = performance.now() - progress*duration;
    timer = setInterval(() => {
      progress = Math.min(1,(performance.now()-started)/duration);
      const step = Math.min(order.length-1,Math.floor(progress*order.length));
      const text = progress >= 1 ? '已按设定顺序分解。'
        : `正在移开第 ${order[step]+1} 号零件 · ${parts[order[step]].model.name}`;
      if (pick('[data-explode-status]').textContent !== text) pick('[data-explode-status]').textContent = text;
      if (progress >= 1) { stop(); refresh(); }
      else if (!refresh(false)) stop();
    },70);
  });
  listen(pick('[data-assembly-use]'), 'click', () => {
    try {
      const model = assemblyModel(parts);
      accept(context.getModel(), model);
      status('已采用装配状态。其他工具可用这个模型查看投影。');
    } catch (error) { status(error.message); }
  });
  paintParts();
  paintDrawing();
  recomputeCollision();
  return () => {
    stop();
    if (queued !== null) cancelAnimationFrame(queued);
    abort.abort();
    graphic.dispose();
    current.geometry.dispose();
    contacts.overlaps.forEach(({geometry}) => geometry.dispose());
  };
}

const viewNames = {front:'主视图', top:'俯视图', left:'左视图'};
const diffColors = {
  before:{unique:'#a73d35',same:'#61706c',changed:'#976018'},
  after:{unique:'#0b7556',same:'#61706c',changed:'#976018'}
};
function comparisonFrame(diff) {
  const contents = Object.fromEntries(Object.keys(viewNames).map(key => [key,
    [...diff[key].before, ...diff[key].after].flatMap(line => [line.a, line.b])]));
  const limits = items => [Math.min(...items), Math.max(...items)];
  const coordinate = (key,axis) => contents[key].map(p => p[axis]);
  const [l0,l1] = limits([...coordinate('front',0), ...coordinate('top',0)]);
  const [h0,h1] = limits([...coordinate('front',1), ...coordinate('left',1)]);
  const [w0,w1] = limits([...coordinate('top',1), ...coordinate('left',0)]);
  const l = l1-l0, h = h1-h0, w = w1-w0;
  const s = Math.min(430/Math.max(l+w,.1), 246/Math.max(h+w,.1));
  const left = [40+l*s+38, 36], front = [40,36], top = [40,36+h*s+40];
  return {s, min:{front:[l0,h0],left:[w0,h0],top:[l0,w0]}, positions:{front,left,top}};
}

function comparisonPicture(diff, when, frame) {
  let svg = '<svg class="wk-comparison-drawing" viewBox="0 0 550 348" role="img" aria-label="'
    + (when === 'before' ? '割补前的三视图' : '割补后的三视图') + '">';
  for (const key of ['front','top','left']) {
    const [x,y] = frame.positions[key];
    const p = point => point.map((n,i) => rounded((n-frame.min[key][i])*frame.s + frame.positions[key][i]));
    svg += '<text x="' + x + '" y="' + (y-11) + '" fill="#526b64" font-size="14">' + viewNames[key] + '</text>';
    const toDraw = [...diff[key][when]].sort((a,b) => Number(a.visible) - Number(b.visible));
    for (const line of toDraw) {
      const [x1,y1] = p(line.a), [x2,y2] = p(line.b);
      svg += '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="'
        + diffColors[when][line.status] + '" stroke-width="' + (line.status === 'same' ? '1.1' : '2.1')
        + '" stroke-linecap="round"' + (line.visible ? '' : ' stroke-dasharray="4 3"') + '/>';
    }
  }
  return svg + '</svg>';
}

function comparison(root, context, draft) {
  let after = context.getModel();
  let before = (draft.change?.after === after ? draft.change.before : draft.baseline) ?? context.getPreviousModel?.();
  root.innerHTML = '<section class="wk-panel wk-model-form"><div class="wk-toolbar wk-compare-actions">'
    + '<button type="button" data-baseline>记住当前模型为对照起点</button>'
    + '<button type="button" data-compare-current>与当前模型对照</button>'
    + '<label>更换对照起点<select data-compare-source><option value="">选择另一个模型</option></select></label>'
    + '</div><div class="wk-diff-legend"><span><i style="--diff-color:#a73d35"></i>消失的线</span>'
    + '<span><i style="--diff-color:#0b7556"></i>新增的线</span>'
    + '<span><i style="--diff-color:#976018"></i>虚实变化</span></div><p class="wk-note" data-compare-status role="status"></p></section>'
    + '<div class="wk-grid wk-compare-layout" data-compare-body></div>';
  const pick = selector => root.querySelector(selector);
  const abort = new AbortController();
  let graphics = [];
  const source = pick('[data-compare-source]');
  for (const item of context.modelOptions()) source.add(new Option(item.name,item.id));
  const listen = (element, event, fn) => element.addEventListener(event, fn, {signal:abort.signal});
  function paint() {
    graphics.forEach(item => item.dispose());
    graphics = [];
    const body = pick('[data-compare-body]');
    const status = pick('[data-compare-status]');
    if (!before) {
      body.innerHTML = '';
      status.textContent = '先记住当前模型，再去开孔或用草图割补。操作完成后，这里会显示两版模型。';
      return;
    }
    try {
      const diff = compareModelViews(before, after);
      const frame = comparisonFrame(diff);
      body.innerHTML = [['before','改动前',before],['after','改动后',after]].map(([key,label,model]) =>
        '<section class="wk-panel wk-model-result"><h3>' + label + ' · ' + escape(model.name) + '</h3>'
        + viewButtons + '<div class="wk-canvas wk-model-preview wk-small-preview" data-compare-view="' + key
        + '"></div><div class="wk-model-projections">' + comparisonPicture(diff,key,frame) + '</div></section>').join('');
      graphics = [preview(pick('[data-compare-view="before"]'), before),
        preview(pick('[data-compare-view="after"]'), after)];
      status.textContent = before === after ? '已记住对照起点。完成一次加工后再回来查看差别。'
        : '两套三视图使用同一比例。虚线和实线以颜色区分变化。';
    } catch (error) { status.textContent = error.message; }
  }
  listen(pick('[data-baseline]'), 'click', () => {
    before = context.getModel();
    after = before;
    draft.baseline = before;
    draft.change = {before, after};
    paint();
  });
  listen(pick('[data-compare-current]'), 'click', () => {
    after = context.getModel();
    draft.change = {before, after};
    paint();
  });
  listen(source, 'change', () => {
    if (!source.value) return;
    try {
      before = context.loadModel(source.value);
      after = context.getModel();
      draft.baseline = before;
      draft.change = {before, after};
      paint();
    } catch (error) { pick('[data-compare-status]').textContent = error.message; }
    finally { source.value = ''; }
  });
  paint();
  return () => { abort.abort(); graphics.forEach(item => item.dispose()); };
}

const drafts = new WeakMap();
const packedModels = new WeakMap();

function packOnce(model, pack) {
  if (!model || !pack) return null;
  if (packedModels.has(model)) return packedModels.get(model);
  const snapshot = pack(model);
  packedModels.set(model,snapshot);
  return snapshot;
}

function restoreModeling(context,id) {
  const saved = context.getState?.('modeling') ?? {};
  const result = {id,tool:saved.tool,machine:{...saved.machine},sketch:{...saved.sketch},assembly:{...saved.assembly,parts:[]}};
  const valid = (value,limit) => Array.isArray(value) && value.length === 3 && value.every(n => Number.isFinite(n) && Math.abs(n) <= limit);
  for (const part of (Array.isArray(saved.assembly?.parts) ? saved.assembly.parts.slice(0,6) : [])) {
    try {
      if (!valid(part.position,30) || !valid(part.rotation,360)) continue;
      const model = context.unpackModel?.(part.model);
      if (!model) continue;
      result.assembly.parts.push({...assemblyPart(model,part.position),rotation:[...part.rotation]});
    } catch { /* Other locally saved parts can still be opened. */ }
  }
  return result;
}

export function mountWorkshopModeling(container, context) {
  let draft = drafts.get(context);
  const projectId = context.getProjectId?.();
  if (!draft || draft.id !== projectId) {
    draft = restoreModeling(context,projectId);
    drafts.set(context, draft);
  }
  container.innerHTML = '<div class="wk-modeling"><div class="wk-toolbar wk-model-tabs" aria-label="建模工具">'
    + categories.map(([id, label]) => '<button type="button" data-model-tool="' + id + '">'
      + label + '</button>').join('') + '</div><div data-model-tool-body></div></div>';
  const body = container.querySelector('[data-model-tool-body]');
  const tools = container.querySelectorAll('[data-model-tool]');
  const abort = new AbortController();
  let cleanup;
  function saveDraft() {
    if (!context.saveState || !context.packModel || !context.getProjectId?.()) return;
    const last = draft.machine.last;
    try {
      context.saveState('modeling',{
        tool:draft.tool, sketch:draft.sketch,
        machine:{...draft.machine,last:last ? {afterId:last.afterId,modern:last.modern,recipe:last.recipe,
          snapshot:last.snapshot ?? packOnce(last.before,context.packModel)} : null},
        assembly:{...draft.assembly,parts:draft.assembly.parts?.map(part => ({
          model:packOnce(part.model,context.packModel),position:[...part.position],rotation:[...part.rotation]
        })) ?? []},
      });
    } catch (error) { context.toast?.(error.message || '暂时无法保存建模设置。'); }
  }
  const accept = (before, after) => {
    draft.change = {before:draft.baseline || before, after};
    draft.baseline = null;
    context.useModel(after);
  };
  function show(id) {
    cleanup?.();
    draft.tool = id;
    context.reportToolMode?.(id);
    tools.forEach(button => button.setAttribute('aria-pressed', button.dataset.modelTool === id));
    const compare = () => show('compare');
    if (id === 'machine') cleanup = machine(body, context, accept, compare, draft.machine, saveDraft);
    else if (id === 'sketch') cleanup = sketch(body, context, accept, compare, draft.sketch, saveDraft);
    else if (id === 'assembly') cleanup = assembly(body, context, accept, draft.assembly, saveDraft);
    else cleanup = comparison(body, context, draft);
    saveDraft();
  }
  tools.forEach(button => button.addEventListener('click', () => show(button.dataset.modelTool),
    {signal:abort.signal}));
  show(categories.some(([id]) => id === draft.tool) ? draft.tool : 'machine');
  return () => { abort.abort(); cleanup?.(); };
}
