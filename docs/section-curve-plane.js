import * as THREE from './vendor/three.module.js';
import {firstAngleFrames,viewFrame} from './workshop-views-core.js?v=20261202-v29';

export const TRACE_AXES={front:[0,2],top:[0,1],left:[1,2]};
const axisNames=['X','Y','Z'];
const views={front:'主视图',top:'俯视图',left:'左视图'};
const validVector=values=>Array.isArray(values)&&values.length===3&&values.every(v=>Number.isFinite(v)&&Math.abs(v)<1e6);

export function readCutCoordinates(text,count,dimension) {
  const rows=String(text).trim().split(/[;；\n]+/).map(row=>row.trim()).filter(Boolean);
  if(rows.length!==count)throw new Error(`请输入 ${count} 个点，每个点用分号或换行分开。`);
  return rows.map(row=>{
    const fields=row.split(/[,，]/).map(field=>field.trim());
    const values=fields.map(Number);
    if(fields.length!==dimension||fields.some(field=>!field)||values.some(value=>!Number.isFinite(value)||Math.abs(value)>=1e8))
      throw new Error(`每个点需要 ${dimension} 个有效坐标，坐标之间用逗号分开。`);
    return values;
  });
}

export function traceWorldPoint(view,coordinates) {
  const axes=TRACE_AXES[view];
  if(!axes)throw new Error('请选择画切迹的视图。');
  const components=[0,0,0];
  axes.forEach((axis,i)=>{components[axis]=coordinates[i];});
  return new THREE.Vector3(...components);
}

function canonicalNormal(normal) {
  const coordinates=normal.toArray();
  const dominant=coordinates.reduce((a,b)=>Math.abs(a)>=Math.abs(b)?a:b);
  if(dominant<0)normal.negate();
  return normal;
}

export function planeFromTrace(view,coordinates,sign=1) {
  const [a,b]=coordinates.map(point=>traceWorldPoint(view,point));
  if(a.distanceTo(b)<1e-7)throw new Error('切迹需要两处不同的点。');
  const line=b.clone().sub(a).normalize();
  const sight=firstAngleFrames('front')[view].n;
  const normal=canonicalNormal(line.clone().cross(sight).normalize()).multiplyScalar(sign<0?-1:1);
  const frame=viewFrame(normal.toArray());
  return {frame,depth:frame.n.dot(a)};
}

export function planeFromPoints(coordinates,sign=1) {
  const [a,b,c]=coordinates.map(point=>new THREE.Vector3(...point));
  const ab=b.clone().sub(a),ac=c.clone().sub(a);
  if(ab.length()<1e-7||ac.length()<1e-7)throw new Error('三个空间点应各不相同。');
  const cross=ab.normalize().cross(ac.normalize());
  if(cross.length()<1e-7)throw new Error('三个点在同一直线上，请换一个点确定平面。');
  const normal=canonicalNormal(cross.normalize()).multiplyScalar(sign<0?-1:1);
  const frame=viewFrame(normal.toArray());
  return {frame,depth:frame.n.dot(a)};
}

export function serializeCutPlane({frame,depth}) {
  return {frame:Object.fromEntries(['u','v','n'].map(axis=>[axis,frame[axis].toArray()])),depth};
}

export function restoreCutPlane(input) {
  if(typeof input==='string') {
    if(input.length>500)return null;
    try {input=JSON.parse(input);}catch{return null;}
  }
  const {frame,depth}=input??{};
  if(!frame||!Number.isFinite(depth)||Math.abs(depth)>=1e6||!['u','v','n'].every(key=>validVector(frame[key])))return null;
  const [u,v,n]=['u','v','n'].map(key=>new THREE.Vector3(...frame[key]));
  if([u,v,n].some(vector=>Math.abs(vector.length()-1)>1e-5)||
     Math.abs(u.dot(v))>1e-5||Math.abs(u.dot(n))>1e-5||Math.abs(v.dot(n))>1e-5)return null;
  return {frame:{u,v,n},depth};
}

export function sectionPlaneControls() {
  return `<details class="section-plane-editor" data-wkv-plane-editor><summary>精确设定截平面</summary>
    <div class="section-plane-toolbar">
      <label>确定切面的方式<select name="cut-mode"><option value="angles">位置和角度</option><option value="trace">在一幅视图画切迹</option><option value="points">输入三个空间点</option></select></label>
      <label data-wkv-cut-distance>法向偏移 <span data-wkv-cut-unit></span><input type="number" data-wkv-cut-number="distance" step="any" inputmode="decimal"></label>
      <label data-wkv-cut-angle>倾角（°）<input type="number" data-wkv-cut-number="tilt" min="-88" max="88" step="any"></label>
      <label data-wkv-cut-angle>倾斜方向（°）<input type="number" data-wkv-cut-number="azimuth" min="-180" max="180" step="any"></label>
      <button type="button" data-wkv-action="contour-number">应用偏移与角度</button>
    </div>
    <p class="wk-note" data-wkv-cut-note>法向偏移从切面刚接触模型的位置量起。改变方向后，偏移沿新切面法向读取。</p>
    <div data-wkv-cut-trace hidden>
      <label>画切迹的视图<select name="cut-view">${Object.entries(views).map(([id,name])=>`<option value="${id}">${name}</option>`).join('')}</select></label>
      <p class="wk-note" data-wkv-trace-axes></p>
      <label>两个切迹点<textarea name="cut-trace" rows="2" maxlength="160" placeholder="10,15; 35,20"></textarea></label>
      <div class="wk-toolbar wkv-controls">
        <label>吸附目标<select name="cut-snap"><option value="all">端点、中点、圆心和轴线</option><option value="axis">圆心和轴线</option><option value="edge">端点和中点</option><option value="off">自由取点</option></select></label>
        <button type="button" data-wkv-action="contour-draw-trace" aria-pressed="false">到三视图点两处</button>
        <button type="button" data-wkv-action="contour-apply-trace">按切迹生成</button>
      </div>
      <p data-wkv-snap-status class="wk-note" aria-live="polite"></p>
      <div class="wk-toolbar wkv-controls section-trace-precision">
        <label>精确取点<select data-wkv-anchor><option value="">选择一个图上要素</option></select></label>
        <label>落点<select name="cut-edit-point"><option value="0">A</option><option value="1">B</option></select></label>
        <button type="button" data-wkv-action="contour-use-anchor">把要素坐标填入选中点</button>
        <label>微调步长<select name="cut-nudge"><option value="0.1">0.1 mm</option><option value="1">1 mm</option><option value="5">5 mm</option></select></label>
        <div class="section-nudge" role="group" aria-label="微调选中的切迹点">
          ${[['ArrowLeft','左'],['ArrowUp','上'],['ArrowDown','下'],['ArrowRight','右']].map(([dir,label])=>`<button type="button" data-wkv-nudge="${dir}">向${label}微调</button>`).join('')}
        </div>
      </div>
    </div>
    <div data-wkv-cut-points hidden>
      <label>三个空间点 (X, Y, Z)<textarea name="cut-points" rows="2" maxlength="240" placeholder="5,5,10; 20,5,15; 5,20,10"></textarea></label>
      <p class="wk-note">各点使用工作模型的坐标。三个点须分开，并且不能在同一直线上。</p>
      <button type="button" data-wkv-action="contour-apply-points">按三点生成</button>
    </div>
    <div class="wk-toolbar"><button type="button" data-wkv-action="contour-flip" hidden>反转切面法向</button><button type="button" data-wkv-action="contour-clear-plane" hidden>使用位置和角度</button></div>
    <p role="status" data-wkv-cut-status></p>
  </details>`;
}

export function traceCoordinateLabel(view) {return TRACE_AXES[view].map(axis=>axisNames[axis]).join('、');}
