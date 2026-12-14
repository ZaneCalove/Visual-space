import * as THREE from 'three';
import {ModelViewer} from './engine.js?v=20261130-learning-v21-r2';
import {voxelFaces} from './voxel-base.js';
import {candidateSection, compareOccupancy} from './workshop-reconstruction-core.js?v=20261202-v29';

const COLOR_A = '#c76337', COLOR_B = '#487ab6';
const PLANES = {x: 'YZ', y: 'XZ', z: 'XY'};
const AXES = ['x', 'y', 'z'];
const short = n => Number(n.toFixed(3));

function sectionPreview(first, second, plane, size) {
  const a = candidateSection(first, plane), b = candidateSection(second, plane);
  const [u, v] = plane.inPlane;
  const factor = Math.min(256 / size[u], 164 / size[v]);
  const W = size[u] * factor, H = size[v] * factor;
  const x0 = 40, y0 = 20, dx = W / a.width, dy = H / a.height;
  const groups = [[], [], []];
  for (let i = 0; i < a.cells.length; i++) {
    const status = a.cells[i] + 2 * b.cells[i];
    if (!status) continue;
    const x = x0 + (i % a.width) * dx;
    const y = y0 + (a.height - 1 - Math.floor(i / a.width)) * dy;
    groups[status - 1].push(`M${x},${y}h${dx}v${dy}h${-dx}z`);
  }
  return `<svg viewBox="0 0 344 215" role="img" aria-label="建议剖切处的两种候选截面差异">
    <rect x="${x0}" y="${y0}" width="${W}" height="${H}" fill="#fbfdfb" stroke="#9aaba4" stroke-dasharray="3 2"/>
    ${groups.map((paths, i) => `<path d="${paths.join(' ')}" fill="${[COLOR_A,COLOR_B,'#dbe4da'][i]}"/>`).join('')}
    <text x="${x0+W+6}" y="${y0+H+4}" fill="#4b6862" font-size="12">${u.toUpperCase()}</text>
    <text x="${x0-16}" y="${y0+5}" fill="#4b6862" font-size="12">${v.toUpperCase()}</text>
  </svg>`;
}

function addDifference(viewer, model, bits, grid, size, color, plane, visible) {
  const [x, y, z] = size;
  const [ox, oy, oz] = model.origin || [0, 0, 0];
  viewer.mesh.material.transparent = true;
  viewer.mesh.material.opacity = .17;
  viewer.mesh.material.depthWrite = false;
  viewer.group.children[1].material.opacity = .27;
  viewer.group.position.set(ox + viewer.d.l / 2 - x / 2, oy + viewer.d.w / 2 - y / 2, oz);
  viewer.axes.visible = false;
  viewer.grid.visible = false;
  viewer.size = Math.max(...size);
  viewer.controls.target.set(0, 0, z * .43);
  viewer.defaultPosition.set(viewer.size * 1.8, viewer.size * 2.2, viewer.size * 1.7);
  viewer.camera.position.copy(viewer.defaultPosition);
  viewer.controls.update();
  viewer.controls.saveState();
  viewer.resize();
  if (bits.some(Boolean)) {
    const faces = voxelFaces({grid: [grid.x, grid.y, grid.z], bits}, size);
    const positions = [];
    for (const face of faces) for (const i of [0, 1, 2, 0, 2, 3]) positions.push(...face[i]);
    const solid = new THREE.BufferGeometry();
    solid.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    solid.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({color, roughness: .86});
    const mesh = new THREE.Mesh(solid, material);
    mesh.position.set(-x/2, -y/2, 0);
    viewer.scene.add(mesh);
  }
  if (!plane) return null;
  const [u, v] = plane.inPlane.map(axis => AXES.indexOf(axis));
  const at = AXES.indexOf(plane.axis);
  const corners = [[0,0], [1,0], [1,1], [0,1]].map(([a,b]) => {
    const point = [0,0,0];
    point[u] = a * size[u]; point[v] = b * size[v]; point[at] = plane.position;
    return new THREE.Vector3(point[0] - x/2, point[1] - y/2, point[2]);
  });
  const geometry = new THREE.BufferGeometry().setFromPoints([...corners, corners[0]]);
  const cuttingPlane = new THREE.Line(geometry, new THREE.LineDashedMaterial({
    color: '#3e827b', dashSize: viewer.size*.035, gapSize: viewer.size*.015, depthTest: false,
  }));
  cuttingPlane.renderOrder = 6;
  cuttingPlane.computeLineDistances();
  cuttingPlane.visible = visible;
  viewer.scene.add(cuttingPlane);
  return cuttingPlane;
}

export function mountCandidateComparison(root, candidates, models, size, initialIndex) {
  const abort = new AbortController();
  const options = models.map((model, index) => `<option value="${index}">${model.name}</option>`).join('');
  root.innerHTML = `<div class="wk-recon-actions">
    <label>左侧方案 <select data-compare="a">${options}</select></label>
    <label>右侧方案 <select data-compare="b">${options}</select></label>
    <label><input type="checkbox" data-compare="plane" checked> 标出建议剖切面</label>
    <button data-compare="reset" type="button">复位观察角度</button>
  </div>
  <p class="wk-note">拖动任一立体，另一侧会同步旋转和缩放。灰绿色是共同结构，橙、蓝分别表示仅该侧具有的实体。</p>
  <div class="wk-recon-compare-pair">
    <div><b data-compare="label-a"></b><div class="wk-recon-preview" data-compare="view-a"></div></div>
    <div><b data-compare="label-b"></b><div class="wk-recon-preview" data-compare="view-b"></div></div>
  </div>
  <div class="wk-recon-compare-section"><div><h3>建议剖切位置</h3><p data-compare="section-status" aria-live="polite"></p></div><div data-compare="section"></div></div>`;
  const item = key => root.querySelector(`[data-compare="${key}"]`);
  const listen = (element, event, fn) => element.addEventListener(event, fn, {signal: abort.signal});
  let viewers = [], planes = [], active = 0, syncing = false, viewerEvents = null;
  const indices = [initialIndex, initialIndex === 0 ? 1 : 0];
  const vectorSize = AXES.map(axis => size[axis]);

  function disposeViewers() {
    viewerEvents?.abort();
    viewers.forEach(viewer => viewer.dispose());
    viewers = [];
    planes = [];
  }

  function synchronize(index) {
    if (syncing || index !== active || viewers.length !== 2) return;
    syncing = true;
    const from = viewers[index], to = viewers[1-index];
    to.controls.target.copy(from.controls.target);
    to.camera.position.copy(from.camera.position);
    to.camera.up.copy(from.camera.up);
    to.camera.zoom = from.camera.zoom;
    to.camera.updateProjectionMatrix();
    to.controls.update();
    syncing = false;
  }

  function display() {
    disposeViewers();
    viewerEvents = new AbortController();
    active = 0;
    item('a').value = indices[0];
    item('b').value = indices[1];
    item('label-a').textContent = '橙色 · ' + models[indices[0]].name;
    item('label-b').textContent = '蓝色 · ' + models[indices[1]].name;
    const first = candidates[indices[0]], second = candidates[indices[1]];
    const {onlyA, onlyB, countA, countB, grid, plane} = compareOccupancy(first, second, size);
    const stages = [item('view-a'), item('view-b')];
    stages.forEach(stage => stage.replaceChildren());
    try {
      for (const [i, stage] of stages.entries()) {
        const model = models[indices[i]];
        const viewer = new ModelViewer(stage, model);
        viewers.push(viewer);
        planes.push(addDifference(viewer, model, i === 0 ? onlyA : onlyB, grid, vectorSize, i === 0 ? COLOR_A : COLOR_B, plane, item('plane').checked));
        const takeControl = () => {
          if (active === i) return;
          active = i;
        };
        for (const event of ['pointerdown','wheel','keydown']) {
          viewer.renderer.domElement.addEventListener(event, takeControl, {signal: viewerEvents.signal, capture:true});
        }
        viewer.controls.addEventListener('change', () => synchronize(i));
      }
      synchronize(0);
    } catch {
      disposeViewers();
      stages.forEach(stage => { stage.textContent = '当前环境无法显示三维，可查看下方截面差异。'; });
    }
    item('plane').disabled = !plane;
    item('reset').disabled = viewers.length !== 2;
    if (!plane) {
      item('section-status').textContent = '按当前网格精度，两种候选的占据区域一致。';
      item('section').replaceChildren();
      return;
    }
    item('section-status').textContent = `当前网格下，平行于 ${PLANES[plane.axis]} 平面、${plane.axis.toUpperCase()} = ${short(plane.position)} 的截面差异最明显。橙色部分只在左侧方案中，蓝色部分只在右侧方案中。左侧有 ${countA} 格特有区域，右侧有 ${countB} 格。`;
    item('section').innerHTML = sectionPreview(first, second, plane, size);
  }

  for (const [i, key] of ['a', 'b'].entries()) {
    listen(item(key), 'change', event => {
      const choice = Number(event.target.value);
      if (choice === indices[1-i]) indices[1-i] = indices[i];
      indices[i] = choice;
      display();
    });
  }
  listen(item('plane'), 'change', () => planes.forEach(plane => { if (plane) plane.visible = item('plane').checked; }));
  listen(item('reset'), 'click', () => {
    active = 0;
    viewers[0]?.reset();
    synchronize(0);
  });
  display();
  return () => { abort.abort(); disposeViewers(); root.replaceChildren(); };
}
