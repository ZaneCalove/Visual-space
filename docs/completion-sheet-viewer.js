import {ModelViewer} from './engine.js?v=20261130-learning-v21-r2';

const quarterTurn = Math.PI / 2;
export const directions = {
  iso: [Math.atan2(2.2, 1.8), .49],
  front: [quarterTurn, 0],
  left: [0, 0],
  top: [quarterTurn, quarterTurn],
};

// candidateMesh emits two triangles per exposed voxel face. Give all faces on
// the same plane a common ID so the renderer can remove the interior grid.
function readFaces(geometry) {
  const positions = geometry.attributes.position.array;
  const normals = geometry.attributes.normal.array;
  const bounds = geometry.boundingBox;
  const center = ['x', 'y', 'z'].map(axis => (bounds.min[axis] + bounds.max[axis]) / 2);
  const point = i => center.map((offset, axis) => positions[i + axis] - offset);
  const planes = new Map();
  const faces = [];
  for (let i = 0; i < positions.length; i += 18) {
    const axis = normals[i] ? 0 : normals[i + 1] ? 1 : 2;
    const sign = Math.sign(normals[i + axis]);
    const key = [axis, sign, positions[i + axis]].join('/');
    if (!planes.has(key)) planes.set(key, planes.size + 1);
    faces.push({a: point(i), b: point(i + 3), d: point(i + 15), axis, sign, plane: planes.get(key)});
  }
  const diagonal = bounds.max.distanceTo(bounds.min);
  return {faces, diagonal};
}

export function parallelCamera(yaw,pitch,width,height,scale) {
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  const low = Math.cos(pitch), high = Math.sin(pitch);
  const direction = [low * cos, low * sin, high];
  const project = ([x, y, z]) => {
    const horizontalDepth = x * cos + y * sin;
    return [
      width / 2 + scale * (y * cos - x * sin),
      height / 2 + scale * (horizontalDepth * high - z * low),
      horizontalDepth * low + z * high,
    ];
  };
  const unproject = (col,row,depth) => {
    const u=(col-width/2)/scale,v=(row-height/2)/scale;
    const along=v*high+depth*low;
    return [along*cos-u*sin,along*sin+u*cos,depth*high-v*low];
  };
  return {project,unproject,direction};
}

export function renderFaces(scene, yaw, pitch, zoom, frame, camera) {
  const {width, height, data} = frame;
  const depths = new Float32Array(width * height).fill(-Infinity);
  const planes = new Uint32Array(width * height);
  const scale = .9 * Math.min(width, height) * zoom / scene.diagonal;
  const {project,direction}=camera??parallelCamera(yaw,pitch,width,height,scale);
  const shades = scene.shades??[[111, 153, 213], [152, 187, 232], [211, 230, 255]];
  const edge = scene.edge??[50,83,132];
  for (const face of scene.faces) {
    if (direction[face.axis] * face.sign <= 1e-7) continue;
    const [x, y, z] = project(face.a);
    const [bx, by, bz] = project(face.b);
    const [dx, dy, dz] = project(face.d);
    const ux = bx - x, uy = by - y;
    const vx = dx - x, vy = dy - y;
    const det = ux * vy - uy * vx;
    if (Math.abs(det) < 1e-10) continue;
    const x0 = Math.max(0, Math.floor(Math.min(x, bx, dx, bx + vx)));
    const y0 = Math.max(0, Math.floor(Math.min(y, by, dy, by + vy)));
    const x1 = Math.min(width, Math.ceil(Math.max(x, bx, dx, bx + vx)));
    const y1 = Math.min(height, Math.ceil(Math.max(y, by, dy, by + vy)));
    const [r, g, b] = shades[face.axis];
    // Invert each projected parallelogram, keeping only the nearest surface.
    for (let row = y0; row < y1; row++) {
      const py = row + .5 - y;
      for (let col = x0; col < x1; col++) {
        const px = col + .5 - x;
        const u = (px * vy - py * vx) / det;
        const v = (py * ux - px * uy) / det;
        if (u < -1e-7 || u > 1.0000001 || v < -1e-7 || v > 1.0000001) continue;
        const depth = z + u * (bz - z) + v * (dz - z);
        const index = row * width + col;
        if (depth <= depths[index]) continue;
        depths[index] = depth;
        planes[index] = face.plane;
        const offset = index * 4;
        data[offset] = r;
        data[offset + 1] = g;
        data[offset + 2] = b;
        data[offset + 3] = 255;
      }
    }
  }
  for (let i = 0; i < planes.length; i++) {
    const id = planes[i];
    if (id && (id !== planes[i - 1] || id !== planes[i + 1] || id !== planes[i - width] || id !== planes[i + width])) {
      data[i * 4] = edge[0];
      data[i * 4 + 1] = edge[1];
      data[i * 4 + 2] = edge[2];
    }
  }
  return depths;
}

function mountCanvasViewer(host, model) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-label', '候选立体。拖动或用方向键旋转，滚轮或加减键缩放，按 Home 复位。');
  canvas.tabIndex = 0;
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:grab';
  const ctx = canvas.getContext('2d');
  const scene = readFaces(model.geometry);
  const controller = new AbortController();
  const options = {signal: controller.signal};
  let [yaw, pitch] = directions.iso;
  let zoom = 1, drag = null, pending = 0;
  host.append(canvas);

  function render() {
    pending = 0;
    const width = host.clientWidth, height = host.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1, 960 / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * ratio));
    canvas.height = Math.max(1, Math.round(height * ratio));
    const frame = ctx.createImageData(canvas.width, canvas.height);
    renderFaces(scene, yaw, pitch, zoom, frame);
    ctx.putImageData(frame, 0, 0);
  }
  function refresh() {
    pitch = Math.max(-quarterTurn, Math.min(quarterTurn, pitch));
    zoom = Math.max(.55, Math.min(2.8, zoom));
    if (!pending) pending = requestAnimationFrame(render);
  }
  function view(key) {
    [yaw, pitch] = directions[key] ?? directions.iso;
    zoom = 1;
    refresh();
  }
  canvas.addEventListener('pointerdown', event => {
    if (drag || event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    drag = {id: event.pointerId, x: event.clientX, y: event.clientY, yaw, pitch};
    canvas.style.cursor = 'grabbing';
  }, options);
  canvas.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.id) return;
    yaw = drag.yaw - (event.clientX - drag.x) * .012;
    pitch = drag.pitch + (event.clientY - drag.y) * .012;
    refresh();
  }, options);
  canvas.addEventListener('lostpointercapture', () => {
    drag = null;
    canvas.style.cursor = 'grab';
  }, options);
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    zoom *= event.deltaY > 0 ? .9 : 1 / .9;
    refresh();
  }, {...options, passive: false});
  canvas.addEventListener('keydown', event => {
    switch (event.key) {
      case 'ArrowLeft': yaw += .12; break;
      case 'ArrowRight': yaw -= .12; break;
      case 'ArrowUp': pitch -= .12; break;
      case 'ArrowDown': pitch += .12; break;
      case '+': case '=': zoom *= 1.1; break;
      case '-': zoom /= 1.1; break;
      case 'Home': view('iso'); break;
      default: return;
    }
    event.preventDefault();
    refresh();
  }, options);
  const observer = new ResizeObserver(refresh);
  observer.observe(host);
  render();
  return {
    view,
    dispose() {
      controller.abort();
      observer.disconnect();
      cancelAnimationFrame(pending);
      canvas.remove();
    },
  };
}

export function mountSheetViewer(host, model) {
  if (typeof WebGL2RenderingContext === 'undefined') return mountCanvasViewer(host, model);
  let viewer;
  try {
    viewer = new ModelViewer(host, model, {study:true});
  } catch {
    host.replaceChildren();
    return mountCanvasViewer(host, model);
  }
  return {
    view(key) {
      if (key === 'iso' || key === 'reset') viewer.reset();
      else viewer.view(key);
    },
    dispose() { viewer.dispose(); },
  };
}
