import * as THREE from './vendor/three.module.js';
import {sectionSnapTargets,snapSectionPoint,renderContourComparison} from './section-workbench-tools.js?v=20261130-workbench-v24';
import {selectCourseSlotEdge} from './beginner-path.js?v=20261130-site-flow-v25';
import {createBracketExample} from './bracket-example.js?v=20261130-workbench-v24';
import {renderSectionExpression,sectionExpressionDefaults,sectionExpressionGeometry,sectionExpressionNames} from './section-expression.js?v=20261130-workbench-v24';
import {diagnoseSectionMesh} from './section-mesh-diagnostics.js?v=20261130-workbench-v24';
import {MODELS, ModelViewer} from './engine.js?v=20261130-learning-v21-r2';
import {drawingLinework} from './projection-geometry.js';
import {SECTION_CURVE_MODELS, SECTION_CURVE_PRESETS, sectionCurveAnalyticInfo, sectionCurveDemo,
  sectionCurveEventDepth, sectionCurveMilestones} from './section-curve-presets.js?v=20261130-workbench-v24';
import {createSectionTeaching, renderSectionPointMarkers, renderSectionProjectionGuides, renderSectionTeaching,
  sectionProjectedSegments, sectionSourceClass, sectionTeachingInspection, sectionTeachingPoints} from './section-curve-teaching.js?v=20261202-v29';
import {planeFromPoints, planeFromTrace, readCutCoordinates, restoreCutPlane, sectionPlaneControls,
  serializeCutPlane, TRACE_AXES, traceCoordinateLabel, traceWorldPoint} from './section-curve-plane.js?v=20261130-workbench-v24';
import {mainDirections, modelOrigin} from './workshop-geometry.js?v=20261202-v29';
import {
  DIRECTIONS, blockerAt, coincidentProjectionEdges, contourAt, firstAngleFrames,
  inspectModel, inspectProjection, planesOf, projectPoint, projectionBounds, sectionAt,
  sectionSnapPoints, tiltedFrame, viewFrame
} from './workshop-views-core.js?v=20261202-v29';

const VIEWS = {front: '主视图', top: '俯视图', left: '左视图'};
const TRIPTYCH_WIDTH = 550, TRIPTYCH_HEIGHT = 375;
const MODES = {
  section: '剖视图', contour: '截交线', expression:'剖切表达对照', auxiliary: '斜面实形', trace: '棱线追踪', compare: '主视方向对比'
};
const NUM = v => Number(v.toFixed(3));
const format = p => p.map(NUM).join(', ');
const svgStart = (width, height, title) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${title}"><title>${title}</title>`;
let graphicSerial = 0;
const assemblyMeshes = new WeakMap();

function drawingScale(extent, w, h, padding) {
  const {min, max} = extent;
  return Math.min((w - padding * 2) / Math.max(max[0] - min[0], .001), (h - padding * 2) / Math.max(max[1] - min[1], .001));
}

function fit(extent, w, h, padding = 20) {
  const {min, max} = extent;
  const scale = drawingScale(extent, w, h, padding);
  return ([u, v]) => [w / 2 + (u - (min[0] + max[0]) / 2) * scale, h / 2 + (v - (min[1] + max[1]) / 2) * scale];
}

const segment = (a, b, stroke, width, dash = '', extra = '') => `<line x1="${NUM(a[0])}" y1="${NUM(a[1])}" x2="${NUM(b[0])}" y2="${NUM(b[1])}" stroke="${stroke}" stroke-width="${width}" ${dash ? `stroke-dasharray="${dash}"` : ''} ${extra}/>`;
const pathOf = (loop, map, close = true) => `M${loop.map(p => map(p).map(NUM).join(',')).join('L')}${close ? 'Z' : ''}`;

function linework(lines, map, includeHidden = true) {
  const strokes = drawingLinework(lines);
  return [false, true].flatMap(visible => (visible || includeHidden) ? strokes.filter(line => line.visible === visible).map(line => segment(map(line.a), map(line.b), visible ? '#314b3a' : '#64776e', visible ? 1.6 : 1.1, visible ? '' : '5 3')) : []).join('');
}

function componentCaps(model,section) {
  if (!model?.workshopAssembly?.components?.length) return [];
  let parts=assemblyMeshes.get(model);
  if (!parts) {
    const positions=model.geometry?.getAttribute('position')?.array;
    if (!positions) return [];
    parts=model.workshopAssembly.components.map(({item,first,count})=>{
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.BufferAttribute(positions.slice(first*9,(first+count)*9),3));
      try {
        return {item,mesh:inspectModel({geometry})};
      } finally {
        geometry.dispose();
      }
    });
    assemblyMeshes.set(model,parts);
  }
  return section.caps.flatMap(({depth,half})=>parts.map(({item,mesh})=>({
    ...contourAt(mesh,section.frame,depth),half,item,
  })));
}

function sectionSVG(section, lines, label, caps = []) {
  const w = 420, h = 290, id = `wk-section-${++graphicSerial}`;
  const map = fit(section.extent, w, h, 37);
  const splitX = NUM(map([section.split, 0])[0]);
  const pattern=(suffix,pitch,angle)=>`<pattern id="${id}-${suffix}" width="${pitch}" height="${pitch}" patternUnits="userSpaceOnUse" patternTransform="rotate(${angle})"><rect width="${pitch}" height="${pitch}" fill="#f6eddb"/><line x1="0" y1="0" x2="0" y2="${pitch}" stroke="#87603b" stroke-width="1"/></pattern>`;
  const byItem=[...new Set(caps.map(cap=>cap.item))].map(item=>pattern('item-'+item,6+Math.floor((item-1)/2)*2,item%2?45:-45)).join('');
  const hatch = `<defs>${pattern('hatch',7,45)}${byItem}<clipPath id="${id}-left"><rect x="0" y="0" width="${splitX}" height="${h}"/></clipPath><clipPath id="${id}-right"><rect x="${splitX}" y="0" width="${w - splitX}" height="${h}"/></clipPath></defs>`;
  const hatching = (caps.length?caps:section.caps).map(cap => {
    const d = cap.loops.map(loop => pathOf(loop, map)).join(' ');
    const clip = cap.half ? `clip-path="url(#${id}-${cap.half})"` : '';
    const fill=cap.item?'item-'+cap.item:'hatch';
    return `<g ${clip}${cap.item?` data-section-component="${cap.item}"`:''}><path d="${d}" fill="url(#${id}-${fill})" fill-rule="evenodd" stroke="#5f4a33" stroke-width="1.2"/>${cap.open.map(line => `<path d="${pathOf(line, map, false)}" fill="none" stroke="#b3532b" stroke-dasharray="4 3"/>`).join('')}</g>`;
  }).join('');
  const center = section.mode === 'half' ? segment([splitX, 24], [splitX, h - 20], '#698177', 1, '10 3 2 3') : '';
  const name = {full: '全剖视图', half: '半剖视图', step: '阶梯剖视图'}[section.mode];
  return `${svgStart(w, h, `${label} ${name}`)}<rect width="${w}" height="${h}" fill="white"/>${hatch}${hatching}${linework(lines, map, false)}${center}<text x="${w / 2}" y="17" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#314b3a">${label} ${name}</text></svg>`;
}

function sectionOutput(section, label = 'A–A', model) {
  const {positionsCount, lines} = cutLines(section);
  return {name: `${label} 剖视图`, svg: sectionSVG(section, lines, label, componentCaps(model,section)), positionsCount,
    svgUnitsPerModelUnit: drawingScale(section.extent, 420, 290, 37),
    source: sectionSource(section)};
}

function cuttingPath(section) {
  const [loU,,loN] = section.extent.min;
  const [hiU,,hiN] = section.extent.max;
  const right = section.caps.at(-1)?.depth ?? loN;
  const left = section.mode === 'half' ? hiN : section.caps[0]?.depth ?? right;
  return section.mode === 'full' ? [[loU,right],[hiU,right]] : [
    [loU,left],[section.split,left],[section.split,right],[hiU,right],
  ];
}

function sectionSource(section) {
  const {u,n} = section.frame;
  const top = Math.abs(n.z) < .5;
  const toSource = ([x,depth]) => {
    const point = u.clone().multiplyScalar(x).addScaledVector(n,depth);
    return [-point.x,top?point.y:-point.z];
  };
  return {view:top?'top':'front',points:cuttingPath(section).map(toSource),direction:toSource([0,-1])};
}

function cuttingLocation(mesh, section, label) {
  const {u, v, n} = section.frame;
  const view = inspectProjection(mesh, {u, v: n, n: v.clone().negate()});
  const w = 330, h = 205, map = fit(view.extent, w, h, 33);
  const [loU] = view.extent.min;
  const [hiU] = view.extent.max;
  const gap = (hiU - loU) * .08;
  const points = cuttingPath(section);
  points[0][0] -= gap;
  points.at(-1)[0] += gap;
  const endpoints = [points[0], points.at(-1)].map(map);
  const arrows = endpoints.map(([x, y]) => `${segment([x, y + 9], [x, y - 10], '#9b451d', 1.8)}<path d="${pathOf([[x - 4, y - 6], [x, y - 13], [x + 4, y - 6]], p => p)}" fill="#9b451d"/><text x="${NUM(x)}" y="${NUM(y - 16)}" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#9b451d">${label[0]}</text>`).join('');
  return `${svgStart(w, h, `剖切位置及 ${label} 观察方向`)}<rect width="${w}" height="${h}" fill="white"/>${linework(view.lines, map, false)}<path d="${pathOf(points, map, false)}" fill="none" stroke="#9b451d" stroke-width="1.8" stroke-dasharray="12 3 2 3"/>${arrows}</svg>`;
}

function cutLines(section) {
  const positionsCount = section.model.geometry.attributes.position.count;
  if (!positionsCount) return {positionsCount, lines: []};
  const clipped = inspectModel(section.model);
  const projection = inspectProjection(clipped, section.frame);
  if (section.mode === 'full') return {positionsCount, lines: projection.lines};
  const lines = projection.lines.filter(line => {
    // The fold of a stepped cut is seen edge-on. It is not an edge of the part.
    return Math.abs(line.a[0] - section.split) > 1e-5 || Math.abs(line.b[0] - section.split) > 1e-5;
  });
  return {positionsCount, lines};
}

export function defaultSection(model) {
  const section = sectionAt(inspectModel(model), viewFrame(DIRECTIONS.front.normal), .51);
  try {
    const {name, svg, svgUnitsPerModelUnit, source} = sectionOutput(section, 'A–A', model);
    return {name, svg, svgUnitsPerModelUnit, source, label:'A–A'};
  } finally {
    section.model.geometry.dispose();
  }
}

const limitRatio = (value, fallback) => Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : fallback;
const sectionLabel = value => /^([A-H])–\1$/.test(value) ? value : 'A–A';
export const MAX_WORKSHOP_SECTIONS = 8;

export function normalizeSectionSpec(input = {}) {
  return {
    direction: Object.hasOwn(DIRECTIONS, input.direction) ? input.direction : 'front',
    mode: ['full', 'half', 'step'].includes(input.mode) ? input.mode : 'full',
    depth: limitRatio(input.depth, .51), second: limitRatio(input.second, .73), split: limitRatio(input.split, .5),
    planes: Array.isArray(input.planes) && input.planes.length === 3 && input.planes.every(Number.isFinite) ? input.planes : undefined,
  };
}

function sectionSetup(mesh, model, spec, reframe = false) {
  const frame = viewFrame(DIRECTIONS[spec.direction].normal);
  const {min, max} = projectionBounds(mesh, frame);
  const offset = projectPoint(frame, new THREE.Vector3(...modelOrigin(model)));
  const bottom = [min[2], min[2], min[0]];
  const spans = [max[2] - min[2], max[2] - min[2], max[0] - min[0]];
  const origins = [offset[2], offset[2], offset[0]];
  const planes = !reframe && spec.planes || [spec.depth, spec.second, spec.split]
    .map((ratio, i) => bottom[i] + spans[i] * ratio + origins[i]);
  const ratios = planes.map((position, i) => (position - origins[i] - bottom[i]) / Math.max(spans[i], 1e-12));
  const relevant = ratios.slice(0, spec.mode === 'full' ? 1 : spec.mode === 'step' ? 3 : 1);
  if (spec.mode === 'half') relevant.push(ratios[2]);
  const outside = relevant.some(ratio => ratio < -1e-7 || ratio > 1+1e-7);
  const bounded = ratios.map(ratio => limitRatio(ratio, .5));
  return {frame, outside, spec: {...spec, depth: bounded[0], second: bounded[1], split: bounded[2], planes}};
}

export function refreshWorkshopSections(entries, model, {reframe = false, legacyControls} = {}) {
  if (!entries.length) return [];
  let mesh;
  return entries.slice(0, MAX_WORKSHOP_SECTIONS).map((entry, index) => {
    const fallback = String.fromCharCode(65 + index);
    const label = sectionLabel(entry?.label ?? `${fallback}–${fallback}`);
    const record = {id: typeof entry?.id === 'string' && /^[\w-]{1,80}$/.test(entry.id) ? entry.id : crypto.randomUUID(),
      label, name: `${label} 剖视图`};
    const spec = normalizeSectionSpec(entry?.spec || (legacyControls && {
      direction: legacyControls.direction, mode: legacyControls['section-mode'],
      depth: Number(legacyControls.depth) / 100, second: Number(legacyControls.second) / 100, split: Number(legacyControls.split) / 100,
    }) || {});
    let section;
    try {
      mesh ??= inspectModel(model);
      const setup = sectionSetup(mesh, model, spec, reframe);
      record.spec = setup.spec;
      if (setup.outside) throw new Error('剖切平面超出当前模型，请重新设置。');
      const {depth, mode, second, split} = setup.spec;
      section = sectionAt(mesh, setup.frame, depth, mode, second, split);
      if (!section.capFaces.length) throw new Error('原剖切面未切到实体，请重新设置。');
      const {svg, svgUnitsPerModelUnit, source} = sectionOutput(section, label, model);
      return {...record, svg, svgUnitsPerModelUnit, source};
    } catch (error) {
      return {...record, spec: record.spec ?? spec, svg: '', review: error.message || '剖视图需要重新设置。'};
    } finally {
      section?.model.geometry.dispose();
    }
  });
}

function standardViews(mesh, direction = 'front') {
  const frames = firstAngleFrames(direction);
  return Object.fromEntries(Object.entries(frames).map(([key, frame]) => [key, inspectProjection(mesh, frame)]));
}

function triptychSize(views) {
  const span = key => views[key].extent.max.slice(0, 2).map((max, axis) => max - views[key].extent.min[axis]);
  const [length, height] = span('front'), [width] = span('left');
  const scale = Math.min((TRIPTYCH_WIDTH - 85) / Math.max(.001, length + width), (TRIPTYCH_HEIGHT - 86) / Math.max(.001, height + width));
  return {length, height, width, scale};
}

function triptych(views, {trace, reverseHits = false, teaching, traceDraft, commonScale, solo, diagnostics} = {}) {
  const w = TRIPTYCH_WIDTH, h = TRIPTYCH_HEIGHT, gap = 17;
  const {length, height, width, scale: fittedScale} = triptychSize(views);
  const scale = commonScale ?? fittedScale;
  const originX = (w - (length + width) * scale) / 2 + length * scale;
  const originY = (h - (height + width) * scale) / 2 + height * scale;
  const maps = {
    front: ([x, y]) => [originX + (x - views.front.extent.max[0]) * scale - gap, originY + (y - views.front.extent.max[1]) * scale - gap],
    top: ([x, y]) => [originX + (x - views.top.extent.max[0]) * scale - gap, originY + (y - views.top.extent.min[1]) * scale + gap],
    left: ([x, y]) => [originX + (x - views.left.extent.min[0]) * scale + gap, originY + (y - views.left.extent.max[1]) * scale - gap]
  };
  const labels = {front: [originX - gap, originY - gap - height * scale - 8], top: [originX - gap, originY + gap + width * scale + 16], left: [originX + gap + width * scale, originY - gap - height * scale - 8]};
  let output = `${svgStart(w, h, '第一角投影三视图')}<rect width="${w}" height="${h}" fill="white"/>${segment([18, originY], [w - 18, originY], '#aabbaf', 1, '6 4')}${segment([originX, 17], [originX, h - 17], '#aabbaf', 1, '6 4')}<text x="18" y="${NUM(originY - 6)}" font-size="11" fill="#586d5d">OX</text>`;
  for (const [key, view] of Object.entries(views)) {
    if(solo&&key!==solo)continue;
    const map = maps[key], [lx, ly] = labels[key];
    output += `<text x="${NUM(lx)}" y="${NUM(ly)}" text-anchor="end" font-size="13" font-family="sans-serif" fill="#405549">${VIEWS[key]}</text>${linework(view.lines, map)}`;
    if(teaching?.stage===3){
      const cutLines=sectionProjectedSegments(teaching.lesson,key,teaching.mode);
      const focused=teaching.view===key?teaching.inspection:null;
      const blocker=focused?.hit.blocker;
      if(blocker){
        const face=blocker.points.map(point=>map(projectPoint(view.frame,point)).map(NUM).join(',')).join(' ');
        output+=`<polygon points="${face}" fill="#5fa2d1" fill-opacity=".27" stroke="#235986" stroke-width="1.2"
          data-section-teaching-blocker="${key}" pointer-events="none" aria-hidden="true"/>`;
      }
      const ordered=[...cutLines.filter(line=>!line.visible),...cutLines.filter(line=>line.visible)];
      for(const line of ordered){
        const selected=focused?.part===line;
        output+=segment(map(line.a),map(line.b),'#b35223',selected?3.5:2,
          line.visible?'':'5 3',`class="section-teaching-segment ${sectionSourceClass(line.source)}${selected?' selected':''}"`);
      }
      if(!traceDraft?.picking)output+=ordered.map(line=>segment(map(line.a),map(line.b),'transparent',11,'',
        `data-section-teaching-segment="${key} ${line.index}" data-section-teaching-part="${line.partId}"
          data-section-teaching-visible="${line.visible}" class="section-teaching-hit"`)).join('');
    }
    if (trace?.edgeId) {
      const parts = view.lines.filter(line => line.edgeId === trace.edgeId);
      if (!parts.length) {
        const points = trace.span.map(point => map(projectPoint(view.frame, point)));
        output += Math.hypot(points[0][0] - points[1][0], points[0][1] - points[1][1]) < 1
          ? `<circle cx="${NUM(points[0][0])}" cy="${NUM(points[0][1])}" r="4" fill="#b35223"/>`
          : segment(...points, '#784c9b', 2.2, '3 3');
      }
      for (const part of parts) output += segment(map(part.a), map(part.b), part.visible ? '#b35223' : '#784c9b', 3.2, part.visible ? '' : '6 3');
    }
    if (trace !== undefined) {
      const hitLines = reverseHits ? [true, false] : [false, true];
      for (const visible of hitLines) view.lines.forEach((line, i) => {
        if (line.visible === visible) output += segment(map(line.a), map(line.b), 'transparent', 9, '', `data-wkv-line="${key} ${i}" class="wkv-hit"`);
      });
    }
  }
  const visible=key=>!solo||key===solo;
  if(teaching){
    const plot=(key,point)=>maps[key](projectPoint(views[key].frame,point));
    const selected=teaching.points.find(point=>point.id===teaching.pointId);
    if(selected&&!solo)output+=renderSectionProjectionGuides(Object.fromEntries(Object.keys(maps).map(key=>[key,plot(key,selected.point)])));
    if(selected?.guide)for(const key of Object.keys(maps).filter(visible)){
      const [a,b]=selected.guide.map(point=>plot(key,point));
      if(Math.hypot(a[0]-b[0],a[1]-b[1])>.5)output+=segment(a,b,'#3973ab',1.4,'5 3','pointer-events="none"');
    }
    for(const key of Object.keys(maps).filter(visible)){
      const markers=renderSectionPointMarkers(teaching.points,point=>plot(key,point),teaching.pointId);
      if(markers)output+=`<g role="group" aria-label="${VIEWS[key]}截交点" data-section-point-view="${key}">${markers}</g>`;
    }
  }
  if(diagnostics?.marks.length)for(const key of Object.keys(maps).filter(visible)){
    output+=sectionDiagnosticMarks(diagnostics,point=>maps[key](projectPoint(views[key].frame,point)));
  }
  if(traceDraft&&visible(traceDraft.key)){
    const {key,points,picking}=traceDraft;
    const view=views[key];
    const [minX,minY]=mapPoint(0),[maxX,maxY]=mapPoint(1);
    function mapPoint(index){
      const bounds=index?view.extent.max:view.extent.min;
      return maps[key](bounds);
    }
    if(picking){
      const reference=maps[key]([0,0]);
      output+=`<rect x="${NUM(minX-9)}" y="${NUM(minY-9)}" width="${NUM(maxX-minX+18)}" height="${NUM(maxY-minY+18)}"
        class="section-trace-hit" data-wkv-cut-pick="${key}" data-x="${reference[0]}" data-y="${reference[1]}" data-scale="${scale}" tabindex="0" role="img" aria-label="${VIEWS[key]}切迹点选区域"/>
        <g data-wkv-snap-preview visibility="hidden" pointer-events="none"><circle r="4.5"/><path d="M-9 0H9M0 -9V9"/></g>`;
    }
    const plotted=points.map(point=>maps[key](projectPoint(view.frame,traceWorldPoint(key,point))));
    if(plotted.length===2)output+=segment(...plotted,'#275c9e',2.5,'5 3','pointer-events="none"');
    output+=plotted.map(([x,y],index)=>`<g pointer-events="none"><circle cx="${NUM(x)}" cy="${NUM(y)}" r="5" fill="#275c9e"/><text x="${NUM(x+8)}" y="${NUM(y-6)}" fill="#23476e" font-size="12">${index?'B':'A'}</text></g>`).join('');
  }
  if(solo&&maps[solo]){
    const [a,b]=[views[solo].extent.min,views[solo].extent.max].map(maps[solo]);
    const crop=[a[0]-24,a[1]-30,b[0]-a[0]+48,b[1]-a[1]+60].map(NUM).join(' ');
    output=output.replace(`viewBox="0 0 ${w} ${h}"`,`viewBox="${crop}"`)
      .replaceAll('第一角投影三视图',VIEWS[solo]+'局部放大');
  }
  return output + '</svg>';
}

function contourExtent(contour) {
  const all = [...contour.loops, ...contour.open].flat();
  if (!all.length) return null;
  const min = [Infinity, Infinity], max = [-Infinity, -Infinity];
  for (const p of all) p.forEach((value, axis) => {
    min[axis] = Math.min(min[axis], value);
    max[axis] = Math.max(max[axis], value);
  });
  return {min, max};
}

const extentInMillimeters = ({min,max}, scale) => `${min.map((value, axis) =>
  NUM((max[axis] - value) * scale)).join(' × ')} mm`;

function sectionProfile(contour, extent, millimeters = null, teaching, classification, diagnostics) {
  if(classification?.contact==='point'){
    return `${svgStart(310,220,'截平面与形体相切于一点')}<rect width="310" height="220" fill="white"/><circle cx="155" cy="105" r="5" fill="#b35223"/><text x="167" y="109" fill="#6d431d" font-size="14">切点</text></svg><p class="wk-note">理论截面退化为一个点，面积为 0。</p>`;
  }
  if (!contour.segments.length) return '<p class="wk-note">当前切面和零件表面没有交线。移动切面可以继续观察。</p>';
  if (!extent) return '<p class="wk-note">当前位置只与零件相切。稍微移动切面可以看出截交线。</p>';
  const map = fit(extent, 310, 220, 26);
  const body = contour.loops.map(loop => pathOf(loop, map)).join(' ');
  const span = millimeters ? `<p class="wk-note">实形外包尺寸约 ${extentInMillimeters(extent, millimeters)}。</p>` : '';
  const showShape=!teaching||teaching.stage===3;
  const shape=showShape?`<path d="${body}" fill="#ffead7" fill-rule="evenodd" stroke="#b35223" stroke-width="2"/>
    ${contour.open.map(line=>`<path d="${pathOf(line,map,false)}" fill="none" stroke="#b35223" stroke-width="2"/>`).join('')}`:'';
  const markers=teaching?renderSectionPointMarkers(teaching.points,point=>map(projectPoint(contour.frame,point)),teaching.pointId):'';
  const selected=teaching?.inspection?.part??teaching?.inspection?.segment;
  const highlight=selected?segment(...selected.span.map(point=>map(projectPoint(contour.frame,point))),'#21588c',3.4):'';
  const issues=diagnostics?sectionDiagnosticMarks(diagnostics,point=>map(projectPoint(contour.frame,point))):'';
  return `${svgStart(310,220,'截交线实形')}<rect width="310" height="220" fill="white"/>${shape}${highlight}${markers}${issues}</svg>
    ${showShape?span:''}`;
}

function auxiliaryCard(view, plane) {
  const w = 420, h = 300, map = fit(view.extent, w, h, 26);
  const shade = plane.faces.map(face => `<path d="${pathOf(face.points.map(point => projectPoint(view.frame, point)), map)}" fill="#e9ae76" fill-opacity=".57"/>`).join('');
  return `${svgStart(w, h, '所选面的垂直辅助投影')}<rect width="${w}" height="${h}" fill="white"/>${shade}${linework(view.lines, map)}</svg>`;
}

function range(name, label, min, max, value, unit = '', step = 1) {
  return `<label class="wkv-range">${label}<output data-show="${name}">${value}${unit}</output><input name="${name}" type="range" min="${min}" max="${max}" value="${value}" step="${step}" data-unit="${unit}"></label>`;
}

function directionOptions(selected, top = false) {
  return Object.entries(DIRECTIONS).filter(([key]) => top || key !== 'top').map(([key, direction]) => `<option value="${key}" ${key === selected ? 'selected' : ''}>${direction.label}</option>`).join('');
}

function sectionControls() {
  return `<div class="wk-toolbar wkv-controls">
    <label>剖切方式<select name="section-mode"><option value="full">全剖</option><option value="half">半剖</option><option value="step">阶梯剖</option></select></label>
    <label>观察方向<select name="direction">${directionOptions('front', true)}</select></label>
    <label>图纸剖视图<select name="saved-section"></select></label>
    <button type="button" data-wkv-action="section-export">加入图纸</button>
    <button type="button" data-wkv-action="section-remove" hidden>移出图纸</button>
  </div><div class="wkv-depths" data-wkv-depth-panel>
    ${sectionDepthControl('depth', '第一段剖切', 51)}
    <div data-step-control hidden>${sectionDepthControl('second', '第二段剖切', 73)}
      ${range('split', '阶梯转折位置', 1, 99, 50, '%', 'any')}</div>
  </div><p class="wk-note">距离从靠近观察者的外侧边界量起。选「新增剖视图」可在同一张图纸保留另一条剖切线。</p><p class="wk-note" data-wkv-info aria-live="polite"></p>
  <div class="wkv-pair"><section class="wk-panel"><h3>剖开后的立体</h3><div class="wkv-viewer" data-wkv-viewer></div></section>
  <section class="wk-panel"><h3>剖切方向上的图</h3><div data-wkv-figure></div></section></div>
  <section class="wk-panel"><h3>剖切位置与方向</h3><div data-wkv-location></div></section>`;
}

function sectionDepthControl(name, label, initial) {
  return `<div class="wk-toolbar wkv-controls wkv-depth-control">
    ${range(name, `${label}位置`, 0, 100, initial, '%', 'any')}
    <label>${label}距离（mm）<input data-wkv-exact="${name}" aria-label="${label}距离（mm）" type="number" min="0" step="any" inputmode="decimal"></label>
    <button type="button" data-wkv-apply-exact="${name}">应用距离</button>
    <label>${label}吸附到<select data-wkv-snap="${name}" aria-label="${label}吸附到"></select></label>
  </div>`;
}

function sectionDiagnosticMarks(data,map) {
  return data.marks.map(({point,label,index})=>{
    const [x,y]=map(point);
    return `<g pointer-events="none" class="section-issue-marker${data.selected===index?' selected':''}">
      <circle cx="${NUM(x)}" cy="${NUM(y)}" r="5"/><text x="${NUM(x+7)}" y="${NUM(y-6)}">${label}</text></g>`;
  }).join('');
}

function comparisonPanel() {
  return `<details class="wk-panel section-compare" data-wkv-compare-panel>
    <summary>同尺度对照两次截切</summary>
    <div class="wk-toolbar wkv-controls">
      <button type="button" data-wkv-action="contour-pin-a">记录当前切面为 A</button>
      <button type="button" data-wkv-action="contour-pin-b">记录当前切面为 B</button>
      <button type="button" data-wkv-action="contour-compare-event">对照关键位置前后</button>
      <button type="button" data-wkv-action="contour-compare-clear">清空对照</button>
      <label>对照视图<select name="compare-view"><option value="front">主视图</option><option value="top">俯视图</option><option value="left">左视图</option></select></label>
      <label>查看方式<select name="compare-layout"><option value="side">并排</option><option value="overlay">叠图</option></select></label>
    </div>
    <p class="wk-note" data-wkv-compare-status aria-live="polite"></p>
    <div data-wkv-compare-result></div>
  </details>`;
}
function contourControls() {
  return `<div class="section-content-setup">
    <div class="wk-toolbar wkv-controls">
      <label>典型案例<select name="cut-preset"><option value="">自定义切面</option>${SECTION_CURVE_PRESETS.map(item=>`<option value="${item.id}">${item.label}</option>`).join('')}</select></label>
      <button type="button" data-wkv-action="contour-reapply">恢复案例初始位置</button>
    </div>
    <p class="wk-note" data-wkv-preset-summary hidden></p>
  </div>
  <div class="wk-toolbar wkv-controls">
    <label>形体<select name="shape">${SECTION_CURVE_MODELS.map(item=>`<option value="${item.id}">${item.label}</option>`).join('')}<option value="expression-bracket">剖切表达支架</option></select></label>
    <label>切面基准方向<select name="direction">${directionOptions('top', true)}</select></label>
    ${range('depth', '切面位置', -8, 108, 50, '%', 'any')}
    ${range('tilt', '倾角', -88, 88, 30, '°', 'any')}
    ${range('azimuth', '倾斜方向', -180, 180, 0, '°', 'any')}
  </div>
  ${sectionPlaneControls()}
  <div class="wk-toolbar wkv-controls wkv-key-positions" aria-label="截交线关键位置">
    <label>关键位置<select name="contour-event"></select></label>
    <button type="button" data-wkv-action="contour-before">前一步</button>
    <button type="button" data-wkv-action="contour-exact">跳到关键位置</button>
    <button type="button" data-wkv-action="contour-after">后一步</button>
  </div><p class="wk-note">切面位置 0% 和 100% 对应两侧的接触边界。对照前一步、关键位置和后一步，观察交线如何变化。</p><p class="wk-note" data-wkv-info aria-live="polite"></p>
  <div data-wkv-diagnostic></div>
  <div data-wkv-teaching></div>
  <div class="wkv-pair"><section class="wk-panel"><h3>切面与空间交线</h3><div class="wkv-viewer" data-wkv-viewer></div></section>
  <section class="wk-panel"><h3>截交线实形</h3><div data-wkv-figure></div></section></div>
  <section class="wk-panel"><div class="section-projection-heading"><h3>截交线的三面投影</h3>
    <label>显示范围<select name="cut-zoom"><option value="">三视图总览</option><option value="front">放大主视图</option><option value="top">放大俯视图</option><option value="left">放大左视图</option></select></label></div>
    <div data-wkv-contour-views></div></section>
  ${comparisonPanel()}
  <section class="wk-panel section-records"><h3>保存截面与出图</h3>
    <div class="wk-toolbar wkv-controls">
      <label>已保存的截面<select name="saved-contour"></select></label>
      <label>截面名称<input name="cut-name" type="text" maxlength="60" placeholder="例如 空心管横截面"></label>
      <button type="button" data-wkv-action="contour-save">保存到当前制图工程</button>
      <button type="button" data-wkv-action="contour-open-sheet" hidden>查看图纸上的断面</button>
      <button type="button" data-wkv-action="contour-remove" hidden>移出该断面</button>
    </div>
    <p class="wk-note" data-wkv-save-note></p>
  </section>`;
}

const expressionGuides={
  original:'外形和位置关系保留在原视图。可以打开来源线，核对横向截面所在位置。',
  full:'沿观察方向剖开整件。可同时看清多个孔槽的内部关系。',
  local:'波浪线围住要揭示的部位。里面显示剖切后的图线和剖面线，外面保留原视图。',
  removed:'把指定位置的截面实形移到视图之外，单独看该截面上的轮廓。',
  overlay:'把转到图面上的截面画在原视图中，轮廓用细实线表达，原视图轮廓仍可辨认。',
};
function expressionControls(){
  const choice=(key,pick)=>`<label>对照${key.toUpperCase()}<select name="expression-${key}">${Object.entries(sectionExpressionNames).map(([id,label])=>
    `<option value="${id}" ${id===pick?'selected':''}>${label}</option>`).join('')}</select></label>`;
  return `<section class="wk-panel section-expression">
    <h3>在同一零件上比较剖切表达</h3>
    <div class="wk-toolbar wkv-controls">
      <label>模型<select name="expression-model"><option value="bracket">含盲孔和通孔的支架</option><option value="current">当前工程模型</option></select></label>
      <label>观察方向<select name="expression-view">${directionOptions('front',true)}</select></label>
      ${choice('a','full')}${choice('b','local')}
      <label class="wkv-inline"><input type="checkbox" name="expression-source" checked>显示断面来源</label>
      <button type="button" data-wkv-action="expression-reset">恢复切面和局部范围</button>
    </div>
    <p class="wk-note">比较全剖和局部剖时，使用同一个剖切深度。对照移出断面和重合断面时，使用同一个横向截面位置。</p>
    <details class="section-plane-editor"><summary>调整剖切位置和局部范围</summary>
      <div class="wk-toolbar wkv-controls">
       ${range('expression-depth','剖切深度',1,99,50,'%','any')}
       ${range('expression-position','横向断面位置',1,99,50,'%','any')}
       ${range('expression-x','局部中心横向',0,100,50,'%')}
       ${range('expression-y','局部中心纵向',0,100,58,'%')}
       ${range('expression-width','局部宽度',12,86,44,'%')}
       ${range('expression-height','局部高度',12,86,68,'%')}
      </div>
    </details>
    <p data-wkv-info class="wk-note" role="status"></p>
    <div class="section-compare-images" data-wkv-expression></div>
    <div class="wk-toolbar"><input type="hidden" name="expression-id"><button type="button" data-wkv-action="expression-handoff">用同一横向截面打开截交线</button><button type="button" data-wkv-action="expression-sheet-a">把表达 A 加入图纸</button><button type="button" data-wkv-action="expression-sheet-b">把表达 B 加入图纸</button></div>
  </section>`;
}
function auxiliaryControls() {
  return `<div class="wk-toolbar wkv-controls"><label>投影到所选面的平行面<select name="face"></select></label>
    <button type="button" data-wkv-action="aux-demo">斜面体示例</button></div>
    <p class="wk-note" data-wkv-info aria-live="polite"></p>
    <div class="wkv-pair"><section class="wk-panel"><h3>在立体上点选一个面</h3><div class="wkv-viewer" data-wkv-viewer></div></section>
    <section class="wk-panel"><h3>辅助视图</h3><div data-wkv-figure></div></section></div>`;
}

function traceControls() {
  return `<div class="wk-toolbar wkv-controls"><label>从列表选投影线<select name="trace-line"></select></label><label class="wkv-inline"><input type="checkbox" name="hidden-priority">重合时优先选虚线</label><button type="button" data-wkv-action="trace-demo">开槽体示例</button></div>
    <div class="wk-toolbar wkv-controls wkv-key-positions" data-wkv-trace-choices hidden>
      <label>对应的空间棱<select name="trace-edge"></select></label><span data-wkv-overlap-count></span>
      <button type="button" data-wkv-action="trace-prev">上一条</button><button type="button" data-wkv-action="trace-next">下一条</button>
    </div>
    <p class="wk-note" data-wkv-info aria-live="polite">点选三视图中的线，追踪它在立体和另两幅图里的位置。</p>
    <p class="wk-note wkv-trace-legend" data-wkv-trace-legend hidden><span>橙色实线 · 可见段</span><span>紫色虚线 · 遮挡段</span><span>蓝色面 · 遮挡表面</span></p>
    <div class="wkv-pair"><section class="wk-panel"><h3>棱、遮挡面和视线</h3><div class="wkv-viewer" data-wkv-viewer></div></section>
    <section class="wk-panel"><h3>点选一条投影线</h3><div data-wkv-figure></div></section></div>`;
}

function comparisonControls() {
  return `<div class="wk-toolbar wkv-controls"><label>方案 A 主视方向<select name="first">${directionOptions('front')}</select></label><label>方案 B 主视方向<select name="second">${directionOptions('left')}</select></label>
    <button type="button" data-wkv-action="compare-demo">L 形体示例</button></div>
    <div class="wk-toolbar wkv-controls"><button type="button" data-wkv-action="apply-first">将方案 A 用作主视</button><button type="button" data-wkv-action="apply-second">将方案 B 用作主视</button><button type="button" data-wkv-action="apply-default">恢复默认主视</button></div>
    <p class="wk-note" data-wkv-info role="status"></p>
    <p class="wk-note">两组图使用相同比例。俯视图在主视图下方，左视图在主视图右侧。</p>
    <div class="wkv-pair"><section class="wk-panel"><h3>方案 A</h3><div data-wkv-figure></div></section>
    <section class="wk-panel"><h3>方案 B</h3><div data-wkv-second></div></section></div>`;
}

const controls = {section: sectionControls, contour: contourControls, expression:expressionControls, auxiliary: auxiliaryControls, trace: traceControls, compare: comparisonControls};

export function mountWorkshopViews(container, context) {
  let active = 'section', viewer = null, viewerModel = null, ownedGeometry = null, frame = 0;
  let model = context.getModel(), mesh = null, projected = null, selectedLine = null, localSample = null;
  let demoShape = null, demoGeometry = null, sectionValue = null, clickOrigin = null;
  let traceChoices = [], sectionMeasure = null, contourEvents = null, currentCut = null, definedCut = null;
  let pickingTrace=false, tracePicks=[], contourFocus=null, savedContourKey=null, loadedContour='', pendingDepth=null;
  let pins={}, comparisonCache=null, expressionExample=null, expressionMemo=null, expressionReset=false;
  let contourCamera=null, cameraTimer=null, diagnosticSelection=null, anchorSignature='', pendingExpressionCut=null;
  let anchorPairs=[];
  const teaching={stage:3,pointId:null,segmentIndex:null,partId:null,partAt:null,view:'front',mode:'observation'};
  const resetTeachingPart=()=>{teaching.partId=null;teaching.partAt=null;};
  const resetTeachingSegment=()=>{teaching.segmentIndex=null;resetTeachingPart();};
  let isMounted = true;
  const saved = context.getState?.('views');
  const controlState = {...saved?.controls};
  const courseFeature=saved?.feature==='slot-floor'?saved.feature:null;
  let traceStarted=false;
  const sceneModels = new Map();
  const overlay = new THREE.Group();
  const select = name => container.querySelector(`[name="${name}"]`);
  const element = name => container.querySelector(`[data-wkv-${name}]`);
  const value = name => select(name).value;
  const fraction = name => Number(value(name)) / 100;
  const feedback = message => { if (element('info')) element('info').textContent = message; };
  const units = () => context.getUnitScale?.() ?? 1;
  const courseReport = context.courseDemo ? context.reportCourse : null;
  const sections = () => context.getSections?.() ?? [];
  const savedSection = () => sections().find(entry => entry.id === value('saved-section'));
  const nextLabel = () => Array.from({length: MAX_WORKSHOP_SECTIONS}, (_, index) => {
    const letter = String.fromCharCode(65 + index);
    return `${letter}–${letter}`;
  }).find(label => !sections().some(entry => entry.label === label));

  function renderSectionChoices(selected = '') {
    const control = select('saved-section');
    const next = nextLabel();
    control.replaceChildren(new Option(next ? `新增剖视图（${next}）` : '已达图纸剖视图上限', ''), ...sections().map(entry =>
      new Option(entry.name + (entry.review ? ' · 待复核' : ''), entry.id)));
    control.value = sections().some(entry => entry.id === selected) ? selected : '';
  }

  function loadSavedSection() {
    const entry = savedSection();
    if (!entry) return;
    const {mode, direction, depth, second, split} = entry.spec;
    select('section-mode').value = mode;
    select('direction').value = direction;
    setRange('depth', depth * 100);
    setRange('second', second * 100);
    setRange('split', split * 100);
  }

  function capture() {
    const entries = [...element('content').querySelectorAll('input[name], select[name], textarea[name]')]
      .filter(control => !['trace-line', 'trace-edge', 'face', 'contour-event'].includes(control.name))
      .map(control => [control.name, control.type === 'checkbox' ? control.checked : control.value]);
    if(active==='contour'){
      entries.push(['defined-cut',definedCut?JSON.stringify(serializeCutPlane(definedCut)):'']);
      entries.push(['teaching-stage',String(teaching.stage)],['teaching-view',teaching.view],['teaching-mode',teaching.mode],
        ['teaching-point',teaching.pointId??''],['teaching-segment',Number.isInteger(teaching.segmentIndex)?String(teaching.segmentIndex):''],
        ['teaching-part',teaching.partId??''],['teaching-part-at',Number.isFinite(teaching.partAt)?String(teaching.partAt):''],
        ['cut-pins',JSON.stringify(pins)],['cut-camera',contourCamera?JSON.stringify(contourCamera):'']);
      entries.push(['diagnostic-point',Number.isInteger(diagnosticSelection)?String(diagnosticSelection):''],
        ['compare-open',element('compare-panel').open],['plane-editor-open',element('plane-editor').open]);
    }
    controlState[active] = Object.fromEntries(entries);
    context.saveState?.('views', {mode: active, controls: controlState,...(courseFeature?{feature:courseFeature}:{})});
  }

  function restore() {
    for (const [name, raw] of Object.entries(controlState[active] || {})) {
      const control = select(name);
      if (!control || !['string', 'boolean'].includes(typeof raw)) continue;
      if (control.type === 'checkbox') control.checked = raw === true;
      else if (control.tagName === 'SELECT') {
        if ([...control.options].some(option => option.value === raw)) control.value = raw;
      } else if (control.type === 'range' && Number.isFinite(Number(raw))) {
        control.value = raw;
        container.querySelector(`[data-show="${name}"]`).value = control.value + control.dataset.unit;
      }else if(active==='expression'&&control.name==='expression-id'){
        if(contourProfiles().some(entry=>entry.id===raw))control.value=raw;
      }else if(active==='contour'&&control.name.startsWith('cut-')&&control.type!=='range'){
        control.value=String(raw).slice(0,240);
      }
    }
  }

  function clearOverlay() {
    for (const child of [...overlay.children]) {
      child.geometry?.dispose();
      child.material?.dispose();
      child.removeFromParent();
    }
  }

  function clearViewer() {
    clearTimeout(cameraTimer);
    clearOverlay();
    overlay.removeFromParent();
    viewer?.dispose();
    viewer = null;
    viewerModel = null;
    ownedGeometry?.dispose();
    ownedGeometry = null;
  }

  function showModel(next, temporary = false) {
    const host = element('viewer');
    if (!host) return;
    if (viewerModel !== next) {
      clearOverlay();
      try {
        if (!viewer) {
          if (host.dataset.unavailable) return;
          viewer = new ModelViewer(host, next);
          viewer.scene.add(overlay);
          viewer.controls.addEventListener('change',()=>{
            if(active!=='contour'||!currentCut)return;
            clearTimeout(cameraTimer);
            cameraTimer=setTimeout(saveContourCamera,160);
          });
        } else {
          const position = viewer.camera.position.clone(), target = viewer.controls.target.clone(), zoom = viewer.camera.zoom;
          viewer.setModel(next);
          viewer.camera.position.copy(position);
          viewer.controls.target.copy(target);
          viewer.camera.zoom = zoom;
          viewer.camera.updateProjectionMatrix();
          viewer.controls.update();
        }
        viewerModel = next;
      } catch {
        clearViewer();
        host.dataset.unavailable = '1';
        host.textContent = '当前浏览器无法显示 3D 预览。旁边的二维投影仍可使用。';
      } finally {
        ownedGeometry?.dispose();
        ownedGeometry = temporary ? next.geometry : null;
      }
    } else {
      clearOverlay();
    }
    if (viewer) overlay.position.copy(viewer.mesh.position);
  }

  function addSegments(segments, color, through = false, dashed = false) {
    if (!viewer || !segments.length) return;
    const data = segments.flatMap(line => line.flatMap(point => point.toArray()));
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(data, 3));
    const material = dashed ? new THREE.LineDashedMaterial({color, depthTest: !through, dashSize: .085, gapSize: .055})
      : new THREE.LineBasicMaterial({color, depthTest: !through});
    const lines = new THREE.LineSegments(geometry, material);
    if (dashed) lines.computeLineDistances();
    lines.renderOrder = through ? 15 : 2;
    overlay.add(lines);
  }

  function addFaces(faces, color) {
    if (!viewer || !faces.length) return;
    const data = faces.flatMap(face => face.points.flatMap(point => point.toArray()));
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(data, 3));
    const material = new THREE.MeshBasicMaterial({color, side: THREE.DoubleSide, transparent: true, opacity: .65, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, depthWrite: false});
    const highlighted = new THREE.Mesh(geometry, material);
    highlighted.renderOrder = 4;
    overlay.add(highlighted);
  }

  function addPlane(contour) {
    if (!viewer) return;
    const size = viewer.size * 1.42;
    const box = viewer.geometry.boundingBox;
    const middle = box.getCenter(new THREE.Vector3());
    const n = contour.frame.n;
    const center = middle.addScaledVector(n, contour.depth - n.dot(middle));
    const surface = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({color: 0x78a493, side: THREE.DoubleSide, transparent: true, opacity: .26, depthWrite: false}));
    surface.position.copy(center);
    surface.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    overlay.add(surface);
  }

  function drawSection() {
    sectionValue = null;
    const mode = value('section-mode');
    container.querySelectorAll('[data-step-control]').forEach(control => { control.hidden = mode !== 'step'; });
    const direction = viewFrame(DIRECTIONS[value('direction')].normal);
    syncSectionMeasurements(direction);
    const stored = savedSection();
    const label = stored?.label ?? nextLabel();
    const {spec} = sectionSetup(mesh, model, {direction: value('direction'), mode, depth: fraction('depth'), second: fraction('second'), split: fraction('split')});
    const section = sectionAt(mesh, direction, spec.depth, mode, spec.second, spec.split);
    const {name, svg, positionsCount, svgUnitsPerModelUnit, source} = sectionOutput(section, label ?? 'A–A', model);
    if (label && section.capFaces.length) sectionValue = {id: stored?.id, label, name, spec, svg, svgUnitsPerModelUnit, source};
    const save = container.querySelector('[data-wkv-action="section-export"]');
    save.textContent = stored ? `更新图纸上的 ${label}` : '加入图纸';
    save.disabled = !sectionValue;
    container.querySelector('[data-wkv-action="section-remove"]').hidden = !stored;
    element('figure').innerHTML = svg;
    element('location').innerHTML = cuttingLocation(mesh, section, label ?? 'A–A');
    if (positionsCount) {
      showModel(section.model, true);
      addFaces(section.capFaces, 0xcc935c);
    } else {
      section.model.geometry.dispose();
      showModel(model);
    }
    const advice = {
      full: '剖切面前方的材料已移去。斜线表示切到的实体，空白处可以观察孔和槽。',
      half: '一半保留原有外形，另一半按同一平面剖切。中间点画线分隔两部分，适合观察有对称面的零件。',
      step: '两段平行剖切面沿同一方向投影。移动两段切面和转折位置，可以同时剖到深度不同的结构。'
    }[mode];
    feedback(`${stored?.review ? `图纸上的 ${label} 待复核。 ${stored.review} ` : ''}${advice}${section.caps.some(cap => cap.open.length) ? ' 截线上存在未闭合的部分，可稍微调整位置。' : ''}`);
    if (courseReport) {
      const scale = units();
      const distance = ratio => `${NUM(sectionMeasure.span * (1 - ratio) * scale)} mm`;
      const modeLabels = {full:'全剖',half:'半剖',step:'阶梯剖'};
      const rows = [
        ['剖切方式', modeLabels[mode]],
        [mode === 'step' ? '第一段距离（距外侧）' : '切面距离（距外侧）', distance(spec.depth)],
      ];
      if (mode === 'step') rows.push(['第二段距离（距外侧）', distance(spec.second)]);
      if (section.caps.some(cap => cap.open.length)) rows.push(['剖面状态', '有未闭合轮廓']);
      else if (section.capFaces.length) {
        const area = section.capFaces.reduce((sum, {points:[a,b,c]}) =>
          sum + b.clone().sub(a).cross(c.clone().sub(a)).length() / 2, 0);
        rows.push(['图中剖面线覆盖的面积', `约 ${NUM(area * scale ** 2)} mm²`]);
      } else rows.push(['剖面状态', '当前没有形成可填充的剖面']);
      courseReport(rows);
    }
  }

  function syncSectionMeasurements(direction) {
    if (sectionMeasure?.mesh !== mesh || sectionMeasure.direction !== value('direction')) {
      const extent = projectionBounds(mesh, direction);
      const span = extent.max[2] - extent.min[2];
      const snaps = sectionSnapPoints(mesh, direction, extent);
      sectionMeasure = {mesh, direction: value('direction'), span, max: extent.max[2], snaps};
      for (const button of container.querySelectorAll('[data-wkv-snap]')) {
        button.replaceChildren(new Option('选择定位点', ''), ...snaps.map(({depth, label}, i) =>
          new Option(`${label} · 距外侧 ${NUM((extent.max[2] - depth) * units())} mm`, String(i))));
      }
    }
    for (const number of container.querySelectorAll('[data-wkv-exact]')) {
      number.max = sectionMeasure.span * units();
      if (number !== document.activeElement) number.value = Number((sectionMeasure.span * (1 - fraction(number.dataset.wkvExact)) * units()).toPrecision(8));
    }
  }

  function setRange(name, next) {
    const input = select(name);
    input.value = Math.min(Number(input.max), Math.max(Number(input.min), next));
    container.querySelector(`[data-show="${name}"]`).value = NUM(Number(input.value)) + input.dataset.unit;
  }

  function locateSection(name, distance) {
    if (!sectionMeasure || !Number.isFinite(distance) || sectionMeasure.span <= 0) return;
    setRange(name, (1 - distance / sectionMeasure.span) * 100);
    const input = container.querySelector(`[data-wkv-exact="${name}"]`);
    input.value = Number((sectionMeasure.span * (1 - fraction(name)) * units()).toPrecision(8));
    capture();
    schedule();
  }

  function getDemoShape(shape) {
    if (shape === 'current') return model;
    if (shape === 'expression-bracket') return expressionExample??=createBracketExample().model;
    if (demoShape?.id === shape) return demoShape.model;
    demoGeometry?.dispose();
    const next=sectionCurveDemo(shape);
    demoGeometry=next.geometry;
    demoShape={id:shape,model:next};
    return next;
  }

  function contourNumber(key) {
    return container.querySelector(`[data-wkv-cut-number="${key}"]`);
  }
  function setCutStatus(message) {element('cut-status').textContent=message;}
  function presetChoice() {return SECTION_CURVE_PRESETS.find(item=>item.id===value('cut-preset'));}
  function contourProfiles() {return context.getContourProfiles?.()??[];}
  function savedProfile() {return contourProfiles().find(item=>item.id===value('saved-contour'));}
  function renderSavedContours(selected=loadedContour) {
    const choices=contourProfiles();
    const signature=JSON.stringify(choices.map(entry=>[entry.id,entry.name,entry.review]));
    const control=select('saved-contour');
    if(savedContourKey!==signature){
      control.replaceChildren(new Option('新建截面',''),...choices.map(entry=>
        new Option(entry.name+(entry.review?' · 待复核':''),entry.id)));
      savedContourKey=signature;
    }
    control.value=choices.some(entry=>entry.id===selected)?selected:'';
    return control.value;
  }
  function loadSavedContour() {
    const entry=savedProfile();
    loadedContour=entry?.id??'';
    if(!entry)return;
    const cut=restoreCutPlane(context.getContourProfileCut?.(entry)??entry.cutFrame);
    select('cut-name').value=String(entry.spec?.controls?.['cut-name']??'').slice(0,60);
    if(!cut){feedback('当前模型暂时无法恢复这个截面。');return;}
    for(const key of ['cut-mode','cut-view','cut-trace','cut-points','cut-preset','direction']){
      const previous=entry.spec?.controls?.[key];
      if(typeof previous==='string'){
        const control=select(key);
        if(control.tagName!=='SELECT'||[...control.options].some(item=>item.value===previous))control.value=previous;
      }
    }
    for(const key of ['tilt','azimuth']){
      const previous=entry.spec?.controls?.[key];
      if(previous!==undefined&&Number.isFinite(Number(previous)))setRange(key,Number(previous));
    }
    select('shape').value='current';
    select('cut-preset').value='';
    definedCut=cut;
    pendingDepth=cut.depth;
    tracePicks=[];
    pickingTrace=false;
    teaching.stage=3;
    teaching.pointId=null;
    resetTeachingSegment();
    setCutStatus('已恢复工程中保存的截平面。');
  }
  function contourGuide(millimeters) {
    const preset=presetChoice();
    element('preset-summary').hidden=!preset;
    element('preset-summary').textContent=preset?.description??'';
    container.querySelector('[data-wkv-action="contour-reapply"]').disabled=!preset;
    const usingSaved=Boolean(savedProfile());
    const mode=value('cut-mode');
    element('cut-points').hidden=mode!=='points';
    element('cut-trace').hidden=mode!=='trace';
    const view=value('cut-view');
    element('trace-axes').textContent=`依次输入 ${traceCoordinateLabel(view)}（mm）。这幅图沿截平面方向观察，看到的是一条切迹。`;
    element('cut-unit').textContent='（mm）';
    element('cut-note').textContent=definedCut
      ?'已确定截平面方向。可以精确移动切面，或反转法向比较两侧。'
      :'法向偏移从切面刚接触模型的位置量起。改变方向后，偏移沿新切面法向读取。';
    container.querySelectorAll('[data-wkv-cut-angle]').forEach(label=>{label.hidden=mode!=='angles'||Boolean(definedCut);});
    container.querySelector('[data-wkv-action="contour-number"]').textContent=definedCut||mode!=='angles'?'应用偏移距离':'应用偏移与角度';
    for(const key of ['direction','tilt','azimuth'])select(key).disabled=Boolean(definedCut);
    container.querySelector('[data-wkv-action="contour-flip"]').hidden=false;
    container.querySelector('[data-wkv-action="contour-clear-plane"]').hidden=!definedCut;
    for(const key of ['distance','tilt','azimuth']){
      const input=contourNumber(key);
      if(document.activeElement===input)continue;
      input.value=key==='distance'?String(Number(((currentCut.depth-contourEvents.min)*millimeters).toFixed(6))):value(key);
    }
    const trigger=container.querySelector('[data-wkv-action="contour-draw-trace"]');
    trigger.setAttribute('aria-pressed',String(pickingTrace));
    trigger.textContent=pickingTrace?'取消点画切迹':'到三视图点两处';
    const isExample=value('shape')!=='current';
    const save=container.querySelector('[data-wkv-action="contour-save"]');
    save.textContent=isExample?'将案例另存为工程':usingSaved?'更新此截面':'保存到当前制图工程';
    const valid=currentCut.contour.loops.length&&!currentCut.contour.open.length&&currentCut.contour.area>1e-10;
    save.disabled=!valid||Boolean(save.dataset.busy)||!(isExample?context.saveContourSample:context.setContourProfile);
    container.querySelector('[data-wkv-action="contour-open-sheet"]').hidden=!contourProfiles().some(item=>item.svg&&!item.review);
    container.querySelector('[data-wkv-action="contour-remove"]').hidden=!usingSaved;
    element('save-note').textContent=isExample
      ?'另存时把案例模型和实际截平面一起保存到「我的工程」。'
      :valid?'可在图纸上排入移出断面，并回到这里继续调整切面。':'切面形成闭合且有面积的轮廓后，可以保存断面。';
  }
  function mark3D(point,color,radius=.012) {
    if(!viewer)return;
    const marker=new THREE.Mesh(new THREE.SphereGeometry(viewer.size*radius,12,8),new THREE.MeshBasicMaterial({color,depthTest:false}));
    marker.position.copy(point);
    marker.renderOrder=16;
    overlay.add(marker);
  }
  function saveContourCamera(){
    if(active!=='contour'||!viewer||!currentCut||viewerModel!==currentCut.demo)return;
    const {camera,controls}=viewer;
    contourCamera={model:currentCut.signature,position:camera.position.toArray(),target:controls.target.toArray(),up:camera.up.toArray(),zoom:camera.zoom};
    capture();
  }
  function restoreContourCamera(){
    const saved=contourCamera;
    const vector=v=>Array.isArray(v)&&v.length===3&&v.every(n=>Number.isFinite(n)&&Math.abs(n)<1e6);
    if(!viewer||saved?.model!==currentCut.signature||![saved.position,saved.target,saved.up].every(vector)||
      !Number.isFinite(saved.zoom)||!saved.up.some(Boolean)||saved.position.every((n,i)=>n===saved.target[i]))return;
    viewer.camera.up.fromArray(saved.up).normalize();
    viewer.camera.position.fromArray(saved.position);
    viewer.controls.target.fromArray(saved.target);
    viewer.camera.zoom=Math.max(viewer.controls.minZoom,Math.min(viewer.controls.maxZoom,saved.zoom));
    viewer.camera.updateProjectionMatrix();
    viewer.controls.update();
  }
  function parseContourValue(value,limit=2400){
    if(typeof value!=='string'||value.length>limit)return null;
    try{const parsed=JSON.parse(value);return parsed&&typeof parsed==='object'?parsed:null;}catch{return null;}
  }
  function meshSignature(mesh,demo){
    let hash=2166136261;
    for(const {points} of mesh.triangles)for(const p of points){
      hash=Math.imul(hash^Math.round(p.x*1e5),16777619);
      hash=Math.imul(hash^Math.round(p.y*1e5),16777619);
      hash=Math.imul(hash^Math.round(p.z*1e5),16777619);
    }
    return [demo.id??'',mesh.triangles.length,hash>>>0].join('/');
  }
  function renderComparison(current,unit){
    const viewKey=value('compare-view');
    const mode=value('compare-layout');
    const status=element('compare-status'), result=element('compare-result');
    const valid=['a','b'].filter(key=>pins[key]?.model===current.signature&&restoreCutPlane(pins[key]?.cut));
    status.textContent=valid.length?valid.map(key=>key.toUpperCase()+' · '+pins[key].label).join('　'):
      Object.keys(pins).length?'对照记录属于另一个模型。返回原模型，或记录当前模型的新切面。':'把当前切面记为 A，移动后记为 B。也可以直接取关键位置的前后两处。';
    if(valid.length!==2){result.replaceChildren();comparisonCache=null;return;}
    if(comparisonCache?.a===pins.a&&comparisonCache.b===pins.b&&comparisonCache.key===viewKey+'/'+mode&&comparisonCache.unit===unit)return;
    const cuts=['a','b'].map(key=>restoreCutPlane(pins[key].cut));
    const contours=cuts.map(({frame,depth})=>contourAt(current.data,frame,depth));
    result.innerHTML=renderContourComparison(...contours,current.views[viewKey],{overlay:mode==='overlay',units:unit,
      labels:[pins.a.label,pins.b.label],viewLabel:VIEWS[viewKey]});
    comparisonCache={a:pins.a,b:pins.b,key:viewKey+'/'+mode,unit};
  }
  function setComparisonPin(key,depth,label){
    if(!currentCut)return;
    pins={...pins,[key]:{model:currentCut.signature,cut:serializeCutPlane({frame:currentCut.plane,depth}),label}};
    if(['a','b'].every(side=>pins[side]?.model===currentCut.signature))element('compare-panel').open=true;
    updateContour();
  }
  function compareMilestone(){
    const index=Number(value('contour-event'));
    const event=contourEvents?.milestones[index];
    if(!currentCut||!event)return;
    for(const [side,command] of [['a','contour-before'],['b','contour-after']]){
      const percent=sectionCurveEventDepth(contourEvents,index,command);
      if(percent===null)return;
      const depth=contourEvents.min+percent/100*(contourEvents.max-contourEvents.min);
      setComparisonPin(side,depth,event.label+(side==='a'?'前':'后')+' · '+NUM(percent)+'%');
    }
    select('compare-layout').value='overlay';
    element('compare-panel').open=true;
    updateContour();
    element('compare-panel').scrollIntoView({block:'nearest',behavior:'smooth'});
  }
  function drawDiagnostic(diagnostic,unit,current){
    const host=element('diagnostic');
    if(diagnostic.state==='closed'){
      host.replaceChildren();
      return {marks:[],selected:null};
    }
    const issues={'free-edge':'接近网格自由边','non-manifold':'接近非流形边','branched':'交线在此分支',
      'near-contact':'靠近接触边界','unmatched':'暂未找到对应的网格边'};
    const marks=diagnostic.endpoints.length?
      diagnostic.endpoints.map((issue,index)=>({...issue,index,label:'断'+(index+1)})):
      diagnostic.contactPoints.slice(0,8).map((point,index)=>({point,index,label:'触'+(index+1)}));
    if(!marks.some(item=>item.index===diagnosticSelection))diagnosticSelection=null;
    const title={open:'截线断口定位',point:'点接触',edge:'棱边接触',face:'贴在表面',outside:'切面在模型外',empty:'当前位置没有截线'}[diagnostic.state];
    host.innerHTML=`<section class="section-cut-diagnostics" aria-label="截线几何诊断">
      <h3>${title??'截线状态'}</h3><p>${diagnostic.message}</p>
      ${marks.length?`<div class="section-issue-list" role="group" aria-label="定位断口或接触点">${marks.map(({index,label,point,kind})=>
        `<button type="button" data-wkv-diagnostic-point="${index}" aria-pressed="${index===diagnosticSelection}">${label} · ${kind?issues[kind]??'观察位置':'接触点'}<small>${format(point.toArray().map(n=>n*unit))} mm</small></button>`).join('')}</div>`:''}
      ${diagnostic.trials.length?`<div class="section-issue-list" role="group" aria-label="试移切面">${diagnostic.trials.map(({delta,state},i)=>
        `<button type="button" data-wkv-diagnostic-move="${i}">试移 ${delta>=0?'+':''}${NUM(delta*unit)} mm · ${state==='closed'?'可闭合':state==='open'?'仍有断口':'未形成断面'}</button>`).join('')}</div>`:''}
    </section>`;
    if(current.demo.sourceOrientation&&diagnostic.state==='open'){
      const note=document.createElement('p');
      note.className='wk-note';
      note.textContent='先按编号在模型上核对自由边或接缝。若偏移后仍在同一网格边断开，可在原建模软件修补后重新导入。';
      const importAction=document.createElement('button');
      importAction.type='button';
      importAction.className='wk-button';
      importAction.dataset.action='upload';
      importAction.textContent='导入修复后的模型';
      host.querySelector('section').append(note,importAction);
    }
    return {marks,selected:diagnosticSelection};
  }
  function snapCandidates(current,key) {
    const cache=current.snapCache??=new Map();
    if(!cache.has(key))cache.set(key,sectionSnapTargets(current.data,current.views[key],current.demo));
    return cache.get(key);
  }
  function worldFromUV(view,uv) {
    return view.frame.u.clone().multiplyScalar(uv[0]).addScaledVector(view.frame.v,uv[1]).toArray();
  }
  function cutPairFromUV(current,key,uv) {
    const world=worldFromUV(current.views[key],uv);
    return TRACE_AXES[key].map(axis=>world[axis]);
  }
  function renderSnapChoices(current,unit) {
    if(value('cut-mode')!=='trace')return;
    const key=value('cut-view'),filter=value('cut-snap');
    const signature=current.signature+'/'+key+'/'+filter+'/'+unit;
    if(signature===anchorSignature)return;
    const candidates=snapCandidates(current,key).points.filter(({kind})=>filter==='axis'?['axis','center'].includes(kind):
      filter==='edge'?['vertex','midpoint'].includes(kind):true);
    const anchor=element('anchor');
    anchor.replaceChildren(new Option('选择一个图上要素',''),...candidates.slice(0,80).map(({label,uv},i)=>{
      const pair=cutPairFromUV(current,key,uv);
      return new Option(label+' · '+format(pair.map(n=>n*unit))+' mm',String(i));
    }));
    anchorPairs=candidates.slice(0,80).map(({uv})=>cutPairFromUV(current,key,uv));
    anchorSignature=signature;
  }
  function drawContour() {
    const demo = getDemoShape(value('shape'));
    if (!sceneModels.has(demo)) {
      sceneModels.clear();
      const data = inspectModel(demo);
      sceneModels.set(demo,{data,views:standardViews(data),signature:meshSignature(data,demo)});
    }
    const {data,views,signature}=sceneModels.get(demo);
    const plane=definedCut?.frame??tiltedFrame(value('direction'),Number(value('tilt')),Number(value('azimuth')));
    const millimeters=value('shape')==='current'?units():demo.mmPerUnit;
    const key=plane.n.toArray().concat(plane.u.toArray()).join('/');
    if (contourEvents?.demo !== demo || contourEvents.key !== key || contourEvents.unit !== millimeters) {
      contourEvents={...sectionCurveMilestones(data,plane),demo,key,unit:millimeters};
      select('contour-event').replaceChildren(...contourEvents.milestones.map(({label,depth},i)=>
        new Option(`${label} · ${NUM((depth-contourEvents.min)*millimeters)} mm`,String(i))));
    }
    const span=contourEvents.max-contourEvents.min;
    if(pendingDepth!==null){
      const wanted=(pendingDepth-contourEvents.min)/Math.max(span,1e-9)*100;
      const input=select('depth');
      input.min=String(Math.min(-8,wanted));
      input.max=String(Math.max(108,wanted));
      setRange('depth',wanted);
      if(definedCut)definedCut.depth=pendingDepth;
      pendingDepth=null;
      capture();
    }
    const depth=contourEvents.min+fraction('depth')*span;
    if(definedCut&&definedCut.depth!==depth){
      definedCut.depth=depth;
      capture();
    }
    if(currentCut?.demo!==demo||currentCut.key!==key||currentCut.depth!==depth){
      const contour=contourAt(data,plane,depth);
      const lesson=createSectionTeaching(data,contour,views,{model:demo});
      const classification=sectionCurveAnalyticInfo(data,plane,depth,millimeters);
      const diagnostic=diagnoseSectionMesh(data,contour,classification);
      if(currentCut){resetTeachingSegment();diagnosticSelection=null;}
      currentCut={demo,key,depth,contour,lesson,classification,diagnostic,extent:contourExtent(contour),data,views,plane,signature};
      if(!lesson.points.some(item=>item.id===teaching.pointId))teaching.pointId=null;
      if(!lesson.segments[teaching.segmentIndex])resetTeachingSegment();
    }
    const {contour,extent,lesson,diagnostic}=currentCut;
    const classification=sectionCurveAnalyticInfo(data,plane,depth,millimeters);
    const points=sectionTeachingPoints(lesson,teaching.stage);
    const selected=points.find(item=>item.id===teaching.pointId);
    const inspection=sectionTeachingInspection(lesson,teaching);
    const presentation={...teaching,points,lesson,inspection};
    const viewKey=value('cut-view');
    const traceDraft=value('cut-mode')==='trace'?{key:viewKey,points:tracePicks,picking:pickingTrace}:null;
    renderSavedContours();
    contourGuide(millimeters);
    renderSnapChoices(currentCut,millimeters);
    renderComparison(currentCut,millimeters);
    const diagnostics=drawDiagnostic(diagnostic,millimeters,currentCut);
    element('figure').innerHTML=sectionProfile(contour,extent,millimeters,presentation,classification,diagnostics);
    element('contour-views').innerHTML=triptych(views,{teaching:presentation,traceDraft,solo:value('cut-zoom'),diagnostics});
    for(const svg of [element('figure'),element('contour-views')]){
      if(svg.querySelector('[data-section-teaching-point]'))svg.querySelector('svg').setAttribute('role','group');
    }
    const courseCenter=context.courseDemo==='auxiliary-sections'&&value('shape')==='current'&&data.analytic?.type==='cylinder'
      ?[data.analytic.size[0]/2,data.analytic.size[1]/2,0]:null;
    element('teaching').innerHTML=renderSectionTeaching(lesson,{...teaching,units:millimeters,unitLabel:'mm',courseCenter,inspection});
    if(contourFocus){
      const {marker,selector}=contourFocus;
      const host=marker?element(marker):container;
      host?.querySelector(selector)?.focus({preventScroll:true});
      contourFocus=null;
    }
    const freshViewer=viewerModel!==demo;
    showModel(demo);
    if(freshViewer)restoreContourCamera();
    addPlane(contour);
    for(const issue of diagnostics.marks){
      const active=issue.index===diagnostics.selected;
      mark3D(issue.point,active?0xad3115:0xe18037,active ? .022 : .012);
      if(active&&issue.nearbyEdge)addSegments([issue.nearbyEdge],0xb33519,true,true);
    }
    if(teaching.stage===3)addSegments(contour.segments,0xb65224,true);
    for(const item of points)mark3D(item.point,item.id===selected?.id?0xb65224:item.kind==='special'?0x3267ae:0x798fa7,
      item.id===selected?.id? .018 : .01);
    if(selected?.guide)addSegments([selected.guide],0x3775ae,true,true);
    if(inspection){
      const selectedStroke=inspection.part??inspection.segment;
      const hit=inspection.hit;
      if(selectedStroke)addSegments([selectedStroke.span],hit.visible?0xb65224:0x784c9b,true,!hit.visible);
      if(hit.ray){
        addSegments([hit.ray],0x29679b,true,true);
        addFaces([hit.blocker],0x4f8dba);
      }
    }
    const event = contourEvents.milestones.find(item => Math.abs(item.depth - depth) <= Math.max(1e-7, Math.abs(depth) * 1e-8));
    if(event?.point)mark3D(event.point,0xbf6829,.019);
    const area = millimeters ? `${NUM(contour.area * millimeters ** 2)} mm²` : `${NUM(contour.area)} 平方模型单位`;
    const summary=classification?.contact==='point'?'截面退化为一点。':
      contour.loops.length?`闭合边界 ${contour.loops.length} 条，网格截面积约 ${area}。`:
      contour.open.length?'当前含有未闭合的截线，可旋转核对缺口。':'当前没有形成闭合截线。';
    const theoretical=classification?.area!==undefined&&!classification.contact
      ?`理论面积 ${NUM(classification.area)} mm²。`:'';
    const measure=classification?.dimensions?.length
      ?`${classification.dimensionLabel??'理论尺寸'} ${classification.dimensions.map(NUM).join(' × ')} mm。`:'';
    feedback(`${event?event.label+'。':''}${classification?classification.label+'。'+classification.explanation+' ':''}${summary} ${measure}${theoretical}`);
    if (courseReport) {
      const scale = units();
      const rows=[['切面位置',`${NUM(fraction('depth')*100)}%`]];
      if(definedCut)rows.push(['截平面法向',format(plane.n.toArray())]);
      else rows.push(['倾角',`${value('tilt')}°`]);
      if (extent) rows.push(['实际截线外包范围', `约 ${extentInMillimeters(extent, scale)}`]);
      if (contour.loops.length && !contour.open.length)
        rows.push(['截面积（网格近似）', `${NUM(contour.area * scale ** 2)} mm²`]);
      else rows.push(['截线状态', contour.open.length ? '有未闭合轮廓' : '当前没有形成闭合截面']);
      courseReport(rows);
    }
  }

  function faceList() {
    return planesOf(mesh).slice(0, 60);
  }

  function setupAuxiliary() {
    const faces = faceList();
    const oblique = faces.findIndex(plane => Math.max(...plane.normal.toArray().map(Math.abs)) < .999);
    select('face').innerHTML = faces.map((plane, i) => `<option value="${i}">面 ${i + 1}，法向（${format(plane.normal.toArray())}）</option>`).join('');
    select('face').value = String(Math.max(0, oblique));
  }

  function drawAuxiliary() {
    const plane = faceList()[Number(value('face'))];
    if (!plane) return;
    const direction = viewFrame(plane.normal.toArray());
    const projection = inspectProjection(mesh, direction);
    element('figure').innerHTML = auxiliaryCard(projection, plane);
    showModel(model);
    addFaces(plane.faces, 0xcf7a39);
    const projectedPoints = plane.faces.flatMap(face => face.points.map(p => projectPoint(direction, p)));
    const [width, height] = [0, 1].map(axis => {
      const coordinates = projectedPoints.map(p => p[axis]);
      return NUM(Math.max(...coordinates) - Math.min(...coordinates));
    });
    feedback(`橙色是所选平面的真实投影。图中宽 ${width}、高 ${height} 个模型单位，面面积约 ${NUM(plane.area)} 平方模型单位。`);
    if (courseReport) {
      const scale = units();
      courseReport([
        ['选中面实形外包范围', `${NUM(width * scale)} × ${NUM(height * scale)} mm`],
        ['选中面面积', `约 ${NUM(plane.area * scale ** 2)} mm²`],
      ]);
    }
  }

  function drawTrace() {
    const picker = select('trace-line');
    if (!projected) {
      projected = standardViews(mesh);
      picker.replaceChildren(new Option('请选实线或虚线', ''));
      for (const [key, view] of Object.entries(projected)) {
        const group = document.createElement('optgroup');
        group.label = VIEWS[key];
        let visible = 0, blocked = 0;
        for (const [index, line] of view.lines.entries()) {
          const label = line.visible ? `实线 ${++visible}` : `虚线 ${++blocked}`;
          group.append(new Option(`${VIEWS[key]} · ${label}`, `${key} ${index}`));
        }
        picker.append(group);
      }
    }
    if(courseFeature&&!traceStarted){
      traceStarted=true;
      const index=selectCourseSlotEdge(projected.left?.lines??[]);
      if(index>=0)locateTrace('left',index,.5);
    }
    const line = selectedLine ? projected[selectedLine.key].lines[selectedLine.index] : null;
    picker.value = selectedLine ? `${selectedLine.key} ${selectedLine.index}` : '';
    element('figure').innerHTML = triptych(projected, {trace: line, reverseHits: select('hidden-priority').checked});
    showModel(model);
    element('trace-choices').hidden = element('trace-legend').hidden = !line;
    if (!line) {
      feedback('点选三视图中的线，追踪它在立体和另两幅图里的位置。');
      return;
    }
    const view = projected[selectedLine.key];
    const selectedChoice = traceChoices.findIndex(choice => choice.index === selectedLine.index);
    select('trace-edge').replaceChildren(...traceChoices.map((choice, i) => new Option(
      `${i + 1}. ${view.lines[choice.index].type} · 此处${choice.visible ? '可见' : '被挡'}`, String(i))));
    select('trace-edge').value = String(selectedChoice);
    element('overlap-count').textContent = traceChoices.length > 1
      ? `此处重合 ${traceChoices.length} 条空间棱，按离观察者由近到远排列。` : '此处对应一条空间棱。';
    for (const [label, disabled] of [['prev', selectedChoice <= 0], ['next', selectedChoice + 1 >= traceChoices.length]])
      container.querySelector(`[data-wkv-action="trace-${label}"]`).disabled = disabled;
    const parts = view.lines.filter(part => part.edgeId === line.edgeId);
    const visible = parts.filter(part => part.visible), hidden = parts.filter(part => !part.visible);
    addSegments(visible.map(part => part.span), 0xc0642c, true);
    addSegments(hidden.map(part => part.span), 0x784c9b, true, true);
    const current = blockerAt(mesh, view, line, selectedLine.t);
    const occluders = hidden.map(part => part === line ? current : blockerAt(mesh, view, part, .5));
    addSegments(occluders.flatMap(hit => hit.ray ? [hit.ray] : []), 0x326c88, true);
    addFaces([...new Set(occluders.flatMap(hit => hit.blocker))], 0x508fa9);
    const spatial = `位置（${format(current.point.toArray())}）。这条空间${line.type}有 ${visible.length} 段可见、${hidden.length} 段被挡。`;
    feedback(`${VIEWS[selectedLine.key]}中的选取点${current.ray ? '被蓝色表面遮挡，蓝线连接选取点与遮挡面' : '可从此方向看到'}。${spatial}`);
  }

  function locateTrace(key, index, t) {
    const view = projected?.[key];
    if (!view?.lines[index]) return;
    const tolerance = Math.max(1e-5, Math.hypot(view.extent.max[0] - view.extent.min[0], view.extent.max[1] - view.extent.min[1]) * .001);
    traceChoices = coincidentProjectionEdges(view, index, t, tolerance);
    selectedLine = {key, index, t};
    schedule();
  }

  function chooseTraceChoice(index) {
    const choice = traceChoices[index];
    if (!choice || !selectedLine) return;
    selectedLine = {key: selectedLine.key, index: choice.index, t: Math.max(.001, Math.min(.999, choice.t))};
    schedule();
  }

  function drawCompare() {
    const first = standardViews(mesh, value('first'));
    const second = standardViews(mesh, value('second'));
    const commonScale = Math.min(triptychSize(first).scale, triptychSize(second).scale);
    element('figure').innerHTML = triptych(first, {commonScale});
    element('second').innerHTML = triptych(second, {commonScale});
    const direction = context.getMainDirection?.() ?? 'front';
    feedback(`工程当前主视方向 · ${mainDirections[direction]}${localSample ? '。返回当前模型后可应用对比方案。' : ''}`);
    for (const key of ['first', 'second', 'default']) {
      const button = container.querySelector(`[data-wkv-action="apply-${key}"]`);
      button.disabled = Boolean(localSample) || (key === 'default' ? direction === 'front' : direction === value(key));
    }
  }

  function resetExpressionRanges(defaults){
    for(const [key,ratio] of Object.entries({depth:defaults.depth,position:defaults.position,x:defaults.center[0],y:defaults.center[1],
      width:defaults.size[0],height:defaults.size[1]}))setRange('expression-'+key,ratio*100);
  }
  function drawExpression(){
    if(value('expression-model')==='bracket'&&!expressionExample)expressionExample=createBracketExample().model;
    const chosen=value('expression-model')==='bracket'?expressionExample:model;
    const direction=value('expression-view');
    if(expressionMemo?.model!==chosen||expressionMemo.direction!==direction){
      const data=chosen===model?mesh:inspectModel(chosen);
      const view=viewFrame(DIRECTIONS[direction].normal);
      expressionMemo={model:chosen,direction,data,view,defaults:sectionExpressionDefaults(data,chosen,view)};
    }
    if(expressionReset){
      resetExpressionRanges(expressionMemo.defaults);
      expressionReset=false;
      capture();
    }
    const options={depth:fraction('expression-depth'),position:fraction('expression-position'),
      center:[fraction('expression-x'),fraction('expression-y')],size:[fraction('expression-width'),fraction('expression-height')]};
    const key=JSON.stringify(options);
    if(expressionMemo.key!==key){
      expressionMemo.result=sectionExpressionGeometry(expressionMemo.data,expressionMemo.view,options);
      expressionMemo.key=key;
    }
    const showSource=select('expression-source').checked;
    element('expression').innerHTML=['a','b'].map(key=>{
      const kind=value('expression-'+key),title=sectionExpressionNames[kind];
      return `<figure><figcaption>${title}</figcaption>${renderSectionExpression(kind,expressionMemo.result,{label:title,showSource})}<p>${expressionGuides[kind]}</p></figure>`;
    }).join('');
    const profile=expressionMemo.result.profile;
    for(const key of ['a','b']){
      const kind=value('expression-'+key);
      const button=container.querySelector(`[data-wkv-action="expression-sheet-${key}"]`);
      button.disabled=kind==='full'||(chosen!==model&&!context.saveContourSample)||!(chosen===model?context.setContourProfile:context.saveContourSample);
      button.title=kind==='full'?'全剖可在「剖视图」中按图纸要求设置':'保存当前表达和切面位置';
    }
    feedback(`当前横向截面有 ${profile.contour.loops.length} 圈闭合边界。可以带同一个模型和切面到截交线。${chosen!==model?'保存表达时会用此支架示例另建工程。':''}`);
    courseReport?.([['剖切表达',sectionExpressionNames[value('expression-a')]+' / '+sectionExpressionNames[value('expression-b')]],
      ['横向截面',NUM(options.position*100)+'%']]);
  }
  function draw() {
    frame = 0;
    if (!isMounted) return;
    try {
      const current = localSample ?? (active === 'compare' ? context.getCanonicalModel?.() : null) ?? context.getModel();
      if (!mesh || current !== model) {
        const next = inspectModel(current);
        model = current;
        mesh = next;
        projected = null;
        selectedLine = null;
        traceChoices = [];
        if (active === 'auxiliary') setupAuxiliary();
      }
      if (active === 'trace' || active === 'compare') courseReport?.([]);
      ({section:drawSection,contour:drawContour,expression:drawExpression,auxiliary:drawAuxiliary,trace:drawTrace,compare:drawCompare}[active])();
    } catch (error) {
      courseReport?.([['图形状态', '暂时无法计算']]);
      feedback(error.message || '暂时无法计算这幅图。请试用简单模型。');
      if (active === 'section') {
        sectionValue = null;
        container.querySelector('[data-wkv-action="section-export"]').disabled = true;
      }
      if (!element('info')) element('figure').textContent = error.message;
    }
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function switchTool(name) {
    if(active==='contour')saveContourCamera();
    clearViewer();
    active = name;
    context.reportToolMode?.(active);
    model = null;
    localSample = null;
    mesh = null;
    selectedLine = null;
    traceChoices = [];
    sectionValue = null;
    projected = null;
    sectionMeasure = null;
    contourEvents=null;
    currentCut=null;
    definedCut=null;
    pickingTrace=false;
    tracePicks=[];
    contourFocus=null;
    savedContourKey=null;
    pendingDepth=null;
    loadedContour='';
    diagnosticSelection=null;
    anchorSignature='';
    comparisonCache=null;
    expressionReset=active==='expression'&&!controlState.expression;
    container.querySelectorAll('[data-wkv-mode]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.wkvMode === active)));
    element('content').innerHTML = controls[active]();
    if(active==='section')renderSectionChoices();
    if(active==='contour')renderSavedContours();
    restore();
    if(active==='contour'){
      const previous=controlState.contour??{};
      element('compare-panel').open=previous['compare-open']===true;
      element('plane-editor').open=previous['plane-editor-open']===true;
      const stage=Number(previous['teaching-stage']);
      teaching.stage=Number.isInteger(stage)&&stage>=0&&stage<=3?stage:3;
      teaching.view=Object.hasOwn(VIEWS,previous['teaching-view'])?previous['teaching-view']:'front';
      teaching.mode=previous['teaching-mode']==='drawing'?'drawing':'observation';
      teaching.pointId=/^[a-z0-9-]{1,70}$/i.test(previous['teaching-point']??'')?previous['teaching-point']:null;
      teaching.segmentIndex=/^\d{1,7}$/.test(previous['teaching-segment']??'')?Number(previous['teaching-segment']):null;
      teaching.partId=/^\d{1,7}:\d{1,7}$/.test(previous['teaching-part']??'')?previous['teaching-part']:null;
      teaching.partAt=previous['teaching-part-at']!==''&&Number.isFinite(Number(previous['teaching-part-at']))?Number(previous['teaching-part-at']):null;
      diagnosticSelection=/^\d{1,4}$/.test(previous['diagnostic-point']??'')?Number(previous['diagnostic-point']):null;
      const restoredPins=parseContourValue(previous['cut-pins']);
      pins=Object.fromEntries(['a','b'].flatMap(key=>{
        const item=restoredPins?.[key];
        return typeof item?.model==='string'&&item.model.length<180&&typeof item.label==='string'&&item.label.length<120&&restoreCutPlane(item.cut)?[[key,item]]:[];
      }));
      contourCamera=parseContourValue(previous['cut-camera']);
      definedCut=restoreCutPlane(previous['defined-cut']);
      loadedContour=savedProfile()?.id??'';
      if(pendingExpressionCut){
        select('shape').value=pendingExpressionCut.shape??'current';
        select('saved-contour').value='';
        select('cut-preset').value='';
        loadedContour='';
        definedCut=pendingExpressionCut;
        pendingExpressionCut=null;
      }
      if(definedCut)pendingDepth=definedCut.depth;
      else if(savedProfile())loadSavedContour();
      if(value('cut-mode')==='trace'){
        try {
          const scale=value('shape')==='current'?units():getDemoShape(value('shape')).mmPerUnit;
          tracePicks=readCutCoordinates(value('cut-trace'),2,2).map(pair=>pair.map(n=>n/scale));
        }
        catch {}
      }
    }
    capture();
    schedule();
  }

  function updateContour() {capture();schedule();}

  function applyContourPreset() {
    const preset=presetChoice();
    if(!preset){schedule();return;}
    select('shape').value=preset.shape;
    select('direction').value=preset.direction;
    select('cut-mode').value='angles';
    definedCut=null;
    pendingDepth=null;
    tracePicks=[];
    pickingTrace=false;
    select('depth').min='-8';
    select('depth').max='108';
    setRange('depth',preset.depth);
    setRange('tilt',preset.tilt);
    setRange('azimuth',preset.azimuth);
    loadedContour='';
    select('saved-contour').value='';
    teaching.pointId=null;
    resetTeachingSegment();
    teaching.stage=3;
    setCutStatus('');
    updateContour();
  }
  function applyDefinedCut(cut,message) {
    definedCut=cut;
    pendingDepth=cut.depth;
    select('cut-preset').value='';
    setCutStatus(message);
    updateContour();
  }
  function applyCutCoordinates(method) {
    const scale=contourEvents?.unit??1;
    const input=select(method==='trace'?'cut-trace':'cut-points');
    const count=method==='trace'?2:3;
    const coordinates=readCutCoordinates(input.value,count,count).map(point=>point.map(value=>value/scale));
    const cut=method==='trace'?planeFromTrace(value('cut-view'),coordinates):planeFromPoints(coordinates);
    tracePicks=method==='trace'?coordinates:[];
    pickingTrace=false;
    applyDefinedCut(cut,method==='trace'?'已按两点生成切迹，并沿当前视图的视线方向延伸成截平面。':'已用三个空间点确定截平面。');
  }
  function applyContourNumbers() {
    if(!currentCut||!contourEvents)return;
    const distance=contourNumber('distance').valueAsNumber;
    if(!Number.isFinite(distance)||Math.abs(distance)>1e7)throw new Error('请输入有效的毫米偏移距离。');
    const angular=!definedCut&&value('cut-mode')==='angles';
    let plane=currentCut.plane;
    if(angular){
      const tilt=contourNumber('tilt').valueAsNumber,azimuth=contourNumber('azimuth').valueAsNumber;
      if(!Number.isFinite(tilt)||!Number.isFinite(azimuth)||Math.abs(tilt)>88||Math.abs(azimuth)>180)
        throw new Error('倾角范围为 −88° 至 88°，倾斜方向范围为 −180° 至 180°。');
      setRange('tilt',tilt);
      setRange('azimuth',azimuth);
      plane=tiltedFrame(value('direction'),tilt,azimuth);
    }
    const bounds=angular?sectionCurveMilestones(currentCut.data,plane):contourEvents;
    pendingDepth=bounds.min+distance/contourEvents.unit;
    select('cut-preset').value='';
    setCutStatus('已按输入值设定切面。');
    updateContour();
  }
  function locationOnTrace(hit,event){
    const key=hit.dataset.wkvCutPick;
    const matrix=hit.ownerSVGElement.getScreenCTM();
    if(!matrix||!contourEvents||!currentCut)return null;
    const place=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
    const scale=Number(hit.dataset.scale);
    const [x,y]=[Number(hit.dataset.x),Number(hit.dataset.y)];
    const raw=[(place.x-x)/scale,(place.y-y)/scale];
    const radius=(event.pointerType==='touch'?22:13)/(Math.hypot(matrix.a,matrix.b)*scale);
    const snap=event.shiftKey?null:snapSectionPoint(snapCandidates(currentCut,key),raw,radius,value('cut-snap'));
    const uv=snap?.position??raw;
    return {pair:cutPairFromUV(currentCut,key,uv),projected:[x+uv[0]*scale,y+uv[1]*scale],snap};
  }
  function snapPreview(event){
    const hit=event.target.closest('[data-wkv-cut-pick]');
    if(active!=='contour'||!hit)return;
    const at=locationOnTrace(hit,event);
    const cursor=hit.ownerSVGElement.querySelector('[data-wkv-snap-preview]');
    if(!at||!cursor)return;
    cursor.setAttribute('visibility','visible');
    cursor.setAttribute('transform',`translate(${at.projected[0]} ${at.projected[1]})`);
    cursor.classList.toggle('snapped',Boolean(at.snap));
    const status=element('snap-status');
    const text=at.snap?`已吸附到${at.snap.label}。`:'自由取点。';
    if(status.textContent!==text)status.textContent=text;
  }
  function formatTracePicks(){
    select('cut-trace').value=tracePicks.map(pair=>pair.map(n=>Number((n*contourEvents.unit).toFixed(6))).join(', ')).join('; ');
  }
  function setTracePoint(index,pair){
    if(index===1&&!tracePicks[0])throw new Error('请先设置 A 点。');
    tracePicks[index]=pair;
    formatTracePicks();
    if(tracePicks.length===2)applyCutCoordinates('trace');
    else{
      setCutStatus('已设置 A 点。选取 B 点后会生成截平面。');
      updateContour();
    }
  }
  const nudgeDirections={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
  function nudgeTrace(key){
    if(!currentCut||!Object.hasOwn(nudgeDirections,key))return;
    const index=Number(value('cut-edit-point'));
    const pair=tracePicks[index];
    if(!pair)throw new Error('先选择要微调的切迹点。');
    const view=value('cut-view'),[a,b]=projectPoint(currentCut.views[view].frame,traceWorldPoint(view,pair));
    const [u,v]=nudgeDirections[key].map(n=>n*Number(value('cut-nudge'))/contourEvents.unit);
    setTracePoint(index,cutPairFromUV(currentCut,view,[a+u,b+v]));
  }
  function pickTraceLocation(hit,event) {
    const at=locationOnTrace(hit,event);
    if(!at)return;
    element('snap-status').textContent=at.snap?`已吸附到${at.snap.label}。`:'自由取点。';
    setTracePoint(tracePicks.length,at.pair);
  }
  async function saveContour() {
    if(!currentCut)return;
    const button=container.querySelector('[data-wkv-action="contour-save"]');
    if(button.disabled)return;
    capture();
    const input={id:loadedContour||undefined,frame:currentCut.plane,depth:currentCut.depth,
      controls:{...controlState.contour},model:currentCut.demo,name:value('cut-name').trim()};
    button.dataset.busy='true';
    button.disabled=true;
    try{
      if(value('shape')!=='current'){
        const entry=await context.saveContourSample(input);
        if(entry)context.toast(context.courseDemo?'案例已另存，可在「我的工程」打开。':'案例已另存并打开断面图纸。');
      }else{
        const entry=context.setContourProfile(input);
        loadedContour=entry.id;
        renderSavedContours();
        select('cut-name').value=entry.spec?.controls?.['cut-name']??input.name;
        setCutStatus('截面已保存。可以在图纸上预览。');
        context.toast('已保存截平面和实形。');
        updateContour();
      }
    }catch(error){context.toast(error.message);}
    finally{delete button.dataset.busy;if(isMounted)schedule();}
  }
  function contourCommand(command) {
    switch(command){
      case 'contour-reapply': applyContourPreset();return;
      case 'contour-pin-a':
      case 'contour-pin-b':
        if(currentCut)setComparisonPin(command.at(-1),currentCut.depth,NUM(fraction('depth')*100)+'% · 当前切面');
        return;
      case 'contour-compare-clear': pins={};updateContour();return;
      case 'contour-compare-event': compareMilestone();return;
      case 'contour-use-anchor':{
        const selected=element('anchor').value;
        if(selected!=='')setTracePoint(Number(value('cut-edit-point')),anchorPairs[Number(selected)]);
        return;
      }
      case 'contour-number': applyContourNumbers();return;
      case 'contour-apply-trace': applyCutCoordinates('trace');return;
      case 'contour-apply-points': applyCutCoordinates('points');return;
      case 'contour-draw-trace':
        pickingTrace=!pickingTrace;
        tracePicks=[];
        if(pickingTrace)select('cut-zoom').value=value('cut-view');
        setCutStatus(pickingTrace?'在放大的视图里依次点 A 和 B。按住 Shift 可暂时关闭吸附。':'已取消点画。');
        schedule();
        if(pickingTrace)element('contour-views').scrollIntoView({block:'center',behavior:'smooth'});
        return;
      case 'contour-clear-plane':
        definedCut=null;
        select('cut-mode').value='angles';
        pickingTrace=false;
        tracePicks=[];
        setCutStatus('已恢复用位置和角度设定截平面。');
        updateContour();return;
      case 'contour-flip':{
        if(!currentCut)return;
        const {u,v,n}=currentCut.plane;
        applyDefinedCut({frame:{u:u.clone(),v:v.clone().negate(),n:n.clone().negate()},depth:-currentCut.depth},
          '已反转法向。同一个平面仍通过原处。');
        return;
      }
      case 'contour-save': void saveContour();return;
      case 'contour-open-sheet': context.openContourSheet?.();return;
      case 'contour-remove':
        if(loadedContour){
          context.removeContourProfile?.(loadedContour);
          loadedContour='';
          renderSavedContours();
          select('cut-name').value='';
          context.toast('此断面已移出图纸。');
          updateContour();
        }
        return;
      case 'contour-before':
      case 'contour-exact':
      case 'contour-after':{
        const depth=sectionCurveEventDepth(contourEvents,Number(value('contour-event')),command);
        if(depth!==null){setRange('depth',depth);updateContour();}
      }
    }
  }
  function teachingClick(event) {
    const move=event.target.closest('[data-wkv-nudge]');
    if(move){
      try{nudgeTrace(move.dataset.wkvNudge);}catch(error){setCutStatus(error.message);}
      return true;
    }
    const issue=event.target.closest('[data-wkv-diagnostic-point]');
    if(issue){
      diagnosticSelection=Number(issue.dataset.wkvDiagnosticPoint);
      contourFocus={selector:`[data-wkv-diagnostic-point="${diagnosticSelection}"]`};
      updateContour();return true;
    }
    const trial=event.target.closest('[data-wkv-diagnostic-move]');
    if(trial){
      const test=currentCut?.diagnostic.trials[Number(trial.dataset.wkvDiagnosticMove)];
      if(test){pendingDepth=test.depth;updateContour();}
      return true;
    }
    const stage=event.target.closest('[data-section-teaching-stage]');
    if(stage){
      teaching.stage=Number(stage.dataset.sectionTeachingStage);
      resetTeachingSegment();
      contourFocus={selector:`[data-section-teaching-stage="${teaching.stage}"]`};
      updateContour();return true;
    }
    const cutHit=event.target.closest('[data-wkv-cut-pick]');
    if(cutHit){
      try{pickTraceLocation(cutHit,event);}
      catch(error){tracePicks=[];setCutStatus(error.message);schedule();}
      return true;
    }
    const selected=event.target.closest('[data-section-teaching-point]');
    if(selected){
      teaching.pointId=selected.dataset.sectionTeachingPoint;
      resetTeachingSegment();
      const view=selected.closest('[data-section-point-view]')?.dataset.sectionPointView;
      if(view)teaching.view=view;
      if(event.type==='keydown'||document.activeElement===selected){
        const viewSelector=view?`[data-section-point-view="${view}"] `:'';
        contourFocus={marker:selected.closest('[data-wkv-figure]')?'figure':'contour-views',
          selector:`${viewSelector}[data-section-teaching-point="${teaching.pointId}"]`};
      }
      updateContour();return true;
    }
    const line=event.target.closest('[data-section-teaching-segment]');
    if(line){
      const [key,index]=line.dataset.sectionTeachingSegment.split(' ');
      teaching.view=key;
      teaching.segmentIndex=Number(index);
      teaching.pointId=null;
      teaching.partId=line.dataset.sectionTeachingPart;
      teaching.partAt=pickPartLocation(line,event);
      updateContour();return true;
    }
    return false;
  }

  function pickPartLocation(line,event){
    const matrix=line.ownerSVGElement?.getScreenCTM();
    if(!matrix||!Number.isFinite(event.clientX)||!Number.isFinite(event.clientY))return .5;
    const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
    const x=Number(line.getAttribute('x1')),y=Number(line.getAttribute('y1'));
    const dx=Number(line.getAttribute('x2'))-x,dy=Number(line.getAttribute('y2'))-y;
    const square=dx*dx+dy*dy;
    if(square<=1e-8)return .5;
    const t=((point.x-x)*dx+(point.y-y)*dy)/square;
    return Math.max(.001,Math.min(.999,t));
  }
  function contourKeyboard(event){
    if(active!=='contour')return;
    if(Object.hasOwn(nudgeDirections,event.key)&&event.target.closest('[data-wkv-nudge],[data-wkv-cut-pick]')){
      event.preventDefault();
      try{nudgeTrace(event.key);}catch(error){setCutStatus(error.message);}
      return;
    }
    if(event.key==='Enter'&&event.target.dataset.wkvCutNumber){
      event.preventDefault();
      try{applyContourNumbers();}
      catch(error){setCutStatus(error.message);}
      return;
    }
    const marker=event.target.closest('[data-section-teaching-point]');
    if(!marker)return;
    if(['Enter',' '].includes(event.key)){event.preventDefault();teachingClick(event);return;}
    const group=marker.closest('[data-section-point-view],svg');
    if(!group||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
    const markers=[...group.querySelectorAll('[data-section-teaching-point]')],index=markers.indexOf(marker);
    const next=event.key==='Home'?0:event.key==='End'?markers.length-1:(index+(['ArrowRight','ArrowDown'].includes(event.key)?1:-1)+markers.length)%markers.length;
    if(!markers[next])return;
    event.preventDefault();
    teachingClick({type:'keydown',target:markers[next]});
  }

  function click(event) {
    const exact = event.target.closest('[data-wkv-apply-exact]')?.dataset.wkvApplyExact;
    if (exact) {
      applyExactDistance(container.querySelector(`[data-wkv-exact="${exact}"]`));
      return;
    }
    const tool = event.target.closest('[data-wkv-mode]');
    if (tool && tool.dataset.wkvMode !== active) {
      switchTool(tool.dataset.wkvMode);
      return;
    }
    const command = event.target.closest('[data-wkv-action]')?.dataset.wkvAction;
    if (command === 'section-export' && sectionValue) {
      const stored = context.setSection(sectionValue);
      renderSectionChoices(stored?.id);
      capture();
      schedule();
      context.toast(`已保存 ${sectionValue.label} 剖视图到图纸。`);
      return;
    }
    if (command === 'section-remove') {
      const stored = savedSection();
      if (stored) context.removeSection?.(stored.id);
      renderSectionChoices();
      capture();
      schedule();
      return;
    }
    if (['apply-first', 'apply-second', 'apply-default'].includes(command) && !localSample) {
      const direction = command === 'apply-default' ? 'front' : value(command.slice(6));
      context.setMainDirection?.(direction);
      schedule();
      return;
    }
    if(active==='expression'){
      if(command==='expression-reset'){expressionReset=true;schedule();return;}
      if(command==='expression-handoff'&&expressionMemo?.result){
        pendingExpressionCut={frame:expressionMemo.result.profile.frame,depth:expressionMemo.result.profile.depth,
          shape:expressionMemo.model===model?'current':'expression-bracket'};
        switchTool('contour');return;
      }
      if(command?.startsWith('expression-sheet-')&&expressionMemo?.result){
        const button=event.target.closest('[data-wkv-action]');
        const kind=value('expression-'+command.at(-1)), result=expressionMemo.result;
        const frame=kind==='local'?expressionMemo.view:result.profile.frame;
        const depth=kind==='local'?result.full.sectionDepth:result.profile.depth;
        const payload={model:expressionMemo.model,frame,depth,id:command.endsWith('-a')&&value('expression-id')||undefined,controls:{
          'cut-name':sectionExpressionNames[kind],'expression-kind':kind,'expression-view':expressionMemo.direction,
          'expression-depth':fraction('expression-depth'),'expression-position':fraction('expression-position'),
          'expression-x':fraction('expression-x'),'expression-y':fraction('expression-y'),
          'expression-width':fraction('expression-width'),'expression-height':fraction('expression-height'),
          'expression-source':select('expression-source').checked,
        }};
        button.disabled=true;
        Promise.resolve().then(()=>payload.model===model?context.setContourProfile(payload):context.saveContourSample(payload)).then(saved=>{
          if(saved){
            if(button.isConnected&&command.endsWith('-a')&&payload.model===model){select('expression-id').value=saved.id;capture();}
            context.toast(`已将 ${saved.name} 加入图纸`);
          }
        }).catch(error=>context.toast(error.message)).finally(()=>{if(button.isConnected)button.disabled=false;});
        return;
      }
    }
    if(active==='contour'){
      if(command?.startsWith('contour-')){
        try{contourCommand(command);}
        catch(error){setCutStatus(error.message);context.toast(error.message);}
        return;
      }
      if(teachingClick(event))return;
    }
    if (command === 'trace-prev' || command === 'trace-next') {
      chooseTraceChoice(Number(value('trace-edge')) + (command === 'trace-prev' ? -1 : 1));
      return;
    }
    const demo = {'aux-demo': 'ramp', 'trace-demo': 'slot', 'compare-demo': 'lblock'}[command];
    if (demo) {
      localSample = localSample?.id === demo ? null : MODELS.find(entry => entry.id === demo);
      const button = event.target.closest('button');
      button.textContent = localSample ? '返回工作台当前模型' : {ramp: '斜面体示例', slot: '开槽体示例', lblock: 'L 形体示例'}[demo];
      schedule();
      return;
    }
    const hit = event.target.closest('[data-wkv-line]');
    if (!hit) return;
    const [key, index] = hit.dataset.wkvLine.split(' ');
    const svg = hit.ownerSVGElement;
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const x = Number(hit.getAttribute('x1')), y = Number(hit.getAttribute('y1'));
    const dx = Number(hit.getAttribute('x2')) - x, dy = Number(hit.getAttribute('y2')) - y;
    const t = ((at.x - x) * dx + (at.y - y) * dy) / (dx * dx + dy * dy);
    locateTrace(key, Number(index), Math.max(.001, Math.min(.999, Number.isFinite(t) ? t : .5)));
  }

  function applyExactDistance(input) {
    if (input?.value) locateSection(input.dataset.wkvExact, Number(input.value) / units());
  }

  function onInput(event) {
    const control = event.target;
    if(active==='expression'&&['expression-model','expression-view'].includes(control.name)&&event.type==='change')expressionReset=true;
    if(active==='contour'){
      const field=control.dataset.sectionTeachingField;
      if(field){
        if(event.type!=='change')return;
        if(field==='point'){teaching.pointId=control.value||null;resetTeachingSegment();}
        else if(field==='segment'){
          teaching.pointId=null;
          teaching.segmentIndex=control.value===''?null:Number(control.value);
          resetTeachingPart();
        }else if(field==='part'){
          teaching.partId=control.value||null;
          teaching.partAt=.5;
        }else{
          teaching[field]=control.value;
          resetTeachingPart();
        }
        contourFocus={selector:`[data-section-teaching-field="${field}"]`};
        updateContour();return;
      }
      if(control.dataset.wkvCutNumber)return;
      if(['cut-preset','saved-contour','cut-mode','cut-view','shape'].includes(control.name)){
        if(event.type!=='change')return;
        if(control.name==='cut-preset'&&control.value){applyContourPreset();return;}
        if(control.name==='saved-contour'){
          loadSavedContour();
          if(!control.value)select('cut-name').value='';
        }
        if(control.name==='cut-mode'||control.name==='cut-view'){
          pickingTrace=false;
          if(control.name==='cut-view'&&value('cut-zoom'))select('cut-zoom').value=control.value;
          tracePicks=[];
          if(control.name==='cut-mode'&&control.value==='angles'&&definedCut)definedCut=null;
        }
        if(control.name==='shape'){
          select('cut-preset').value='';
          select('saved-contour').value='';
          loadedContour='';
          definedCut=null;
          tracePicks=[];
          pickingTrace=false;
          teaching.pointId=null;
        }
      }
    }
    if (control.dataset.wkvExact) {
      if (event.type === 'change') applyExactDistance(control);
      return;
    }
    if (control.dataset.wkvSnap) {
      if (event.type === 'change' && control.value !== '') {
        const snap = sectionMeasure?.snaps[Number(control.value)];
        if (snap) locateSection(control.dataset.wkvSnap, sectionMeasure.max - snap.depth);
        control.value = '';
      }
      return;
    }
    if (!control.name) return;
    if (control.name === 'saved-section') loadSavedSection();
    if (control.name === 'trace-line') {
      const [key,index] = control.value.split(' ');
      if (key) locateTrace(key, Number(index), .5);
      else { selectedLine = null; traceChoices = []; }
    }
    if (control.name === 'trace-edge' && control.value !== '') chooseTraceChoice(Number(control.value));
    if (control.type === 'range') container.querySelector(`[data-show="${control.name}"]`).value = NUM(Number(control.value)) + control.dataset.unit;
    capture();
    schedule();
  }

  function pointerDown(event) {
    clickOrigin = event.target.matches('.wkv-viewer canvas') ? [event.clientX, event.clientY] : null;
  }

  function pointerUp(event) {
    if (active !== 'auxiliary' || !clickOrigin || !viewer || !event.target.matches('.wkv-viewer canvas')) return;
    if (Math.hypot(event.clientX - clickOrigin[0], event.clientY - clickOrigin[1]) > 5) return;
    const rect = event.target.getBoundingClientRect();
    const cursor = new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(cursor, viewer.camera);
    const hit = ray.intersectObject(viewer.mesh)[0];
    if (!hit?.face) return;
    const point = hit.point.clone().sub(viewer.mesh.position);
    const index = faceList().findIndex(face => face.normal.dot(hit.face.normal) > 1 - 1e-5 && Math.abs(face.offset - face.normal.dot(point)) < 1e-5);
    if (index >= 0) {
      select('face').value = String(index);
      schedule();
    }
  }

  container.innerHTML = `<div class="wkv-workbench"><div class="wkv-tabs" aria-label="投影观察工具">${Object.entries(MODES).map(([key, name]) => `<button type="button" data-wkv-mode="${key}" aria-pressed="false">${name}</button>`).join('')}</div><div data-wkv-content></div></div>`;
  container.addEventListener('click', click);
  container.addEventListener('keydown', contourKeyboard);
  container.addEventListener('input', onInput);
  container.addEventListener('change', onInput);
  const rememberDisclosure=event=>{
    if(active==='contour'&&event.target.matches('[data-wkv-compare-panel],[data-wkv-plane-editor]'))capture();
  };
  container.addEventListener('toggle',rememberDisclosure,true);
  container.addEventListener('pointermove',snapPreview);
  container.addEventListener('pointerdown', pointerDown);
  window.addEventListener('pagehide',saveContourCamera,true);
  container.addEventListener('pointerup', pointerUp);
  switchTool(Object.hasOwn(MODES, saved?.mode) ? saved.mode : active);
  return () => {
    saveContourCamera();
    isMounted = false;
    cancelAnimationFrame(frame);
    clearViewer();
    demoGeometry?.dispose();
    expressionExample?.geometry.dispose();
    window.removeEventListener('pagehide',saveContourCamera,true);
    container.removeEventListener('toggle',rememberDisclosure,true);
    container.removeEventListener('pointermove',snapPreview);
    container.removeEventListener('click', click);
    container.removeEventListener('keydown', contourKeyboard);
    container.removeEventListener('input', onInput);
    container.removeEventListener('change', onInput);
    container.removeEventListener('pointerdown', pointerDown);
    container.removeEventListener('pointerup', pointerUp);
  };
}
