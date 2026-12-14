import * as THREE from './vendor/three.module.js';
import {mainDirection, modelOrigin} from './workshop-geometry.js';
import {renderSectionExpression,sectionExpressionGeometry,sectionExpressionNames} from './section-expression.js?v=20261130-workbench-v24';
import {DIRECTIONS, viewFrame, contourAt, firstAngleFrames, inspectModel, projectPoint} from './workshop-views-core.js?v=20261202-v29';

export const MAX_CONTOUR_PROFILES = 4;
const fmt=value=>Number(value.toFixed(5));
const vector=value=>Array.isArray(value)&&value.length===3&&value.every(Number.isFinite);
const values=value=>value?.toArray?.()??value;
const toVector=value=>new THREE.Vector3(...value);
const identity=([x,y,z])=>[x,y,z];
const opposite=([x,y,z])=>[-x,-y,z];
const left=([x,y,z])=>[-y,x,z];
const right=([x,y,z])=>[y,-x,z];
const forward={front:identity,rear:opposite,left,right};
const inverse={front:identity,rear:opposite,left:right,right:left};
const profileId=id=>typeof id==='string'&&/^[\w-]{1,80}$/.test(id);
const profileLabel=label=>typeof label==='string'&&/^([I-L])–\1$/.test(label);
const expressionKinds=new Set(['local','removed','overlay']);
const profileName=(label,controls)=>label+' '+(String(controls?.['cut-name']??'').trim().slice(0,60)||'移出断面');

function cleanControls(input) {
  return Object.fromEntries(Object.entries(input??{}).filter(([key,value])=>
    /^[a-z][a-z0-9-]{0,39}$/.test(key)&&((typeof value==='string'&&value.length<=180)||
      typeof value==='boolean'||Number.isFinite(value)||
      Array.isArray(value)&&value.length===3&&value.every(vector))));
}

function cleanFrame(frame) {
  const axes=['u','v','n'].map(axis=>values(frame?.[axis]));
  if (!axes.every(vector)) return null;
  const [u,v,n]=axes.map(toVector);
  if (axes.some(axis=>Math.abs(Math.hypot(...axis)-1)>1e-5)||
    Math.abs(u.dot(v))>1e-5||Math.abs(u.dot(n))>1e-5||Math.abs(v.dot(n))>1e-5||
    u.clone().cross(v).dot(n)>-.99999) return null;
  return {u:u.toArray(),v:v.toArray(),n:n.toArray()};
}

export function contourProfileCut(entry, model, direction) {
  const saved=cleanFrame(entry?.spec?.frame);
  const depth=entry?.spec?.depth;
  if (!saved||!Number.isFinite(depth)||Math.abs(depth)>1e8) return null;
  const rotate=forward[mainDirection(direction)];
  const frame=Object.fromEntries(Object.entries(saved).map(([axis,point])=>[axis,rotate(point)]));
  const localDepth=depth-toVector(frame.n).dot(toVector(modelOrigin(model)));
  return {frame,depth:localDepth};
}

export function validateContourProfileList(list) {
  if (list===undefined) return [];
  if (!Array.isArray(list)||list.length>MAX_CONTOUR_PROFILES||
    !list.every(entry=>entry?.kind==='profile'&&profileId(entry.id)&&profileLabel(entry.label)&&cleanFrame(entry.spec?.frame)&&
      Number.isFinite(entry.spec.depth)&&Math.abs(entry.spec.depth)<=1e8)||
    new Set(list.map(entry=>entry.id)).size!==list.length||new Set(list.map(entry=>entry.label)).size!==list.length) {
    throw new Error('工程包含无效的移出断面设置。');
  }
  return list.map(({id,label,spec,requiresReview})=>({
    kind:'profile',id,label,name:profileName(label,spec.controls),
    spec:{frame:cleanFrame(spec.frame), depth:spec.depth, direction:mainDirection(spec.direction), controls:cleanControls(spec.controls)},
    ...(requiresReview===true ? {requiresReview:true} : {}),
  }));
}

function profileSource(contour) {
  const frames=firstAngleFrames('front');
  for (const [view,frame] of Object.entries(frames)) {
    if (Math.abs(contour.frame.n.dot(frame.n))>1e-7) continue;
    const normal=[contour.frame.n.dot(frame.u),contour.frame.n.dot(frame.v)];
    const length=Math.hypot(...normal);
    if (length<1e-8) continue;
    const direction=normal.map(value=>-value/length);
    const tangent=[-direction[1],direction[0]];
    const samples=contour.segments.flat().map(p=>projectPoint(frame,p).slice(0,2));
    const tangentCoordinate=point=>point[0]*tangent[0]+point[1]*tangent[1];
    let first=samples[0], last=first;
    for (const point of samples) {
      if (tangentCoordinate(point)<tangentCoordinate(first)) first=point;
      if (tangentCoordinate(point)>tangentCoordinate(last)) last=point;
    }
    if (tangentCoordinate(last)-tangentCoordinate(first)>1e-7) return {view,points:[first,last],direction};
  }
  return null;
}

function profileSVG(contour,label) {
  const page=[320,220], padding=25;
  const min=[Infinity,Infinity], max=[-Infinity,-Infinity];
  for (const [x,y] of contour.loops.flat()) {
    min[0]=Math.min(min[0],x); min[1]=Math.min(min[1],y);
    max[0]=Math.max(max[0],x); max[1]=Math.max(max[1],y);
  }
  const span=max.map((hi,axis)=>hi-min[axis]);
  if (span.some(value=>!(value>0))) throw new Error('当前切面没有形成可出图的闭合断面。');
  const scale=Math.min(...span.map((value,axis)=>(page[axis]-2*padding)/value));
  const offset=span.map((value,axis)=>(page[axis]-value*scale)/2);
  const d=contour.loops.map(loop=>'M'+loop.map(point=>point.map((value,axis)=>fmt(offset[axis]+(value-min[axis])*scale)).join(',')).join('L')+'Z').join(' ');
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 220" role="img" aria-label="'+label+' 移出断面实形">'+
    '<rect width="320" height="220" fill="white"/>'+
    '<defs><pattern id="contour-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">'+
    '<line x1="0" y1="0" x2="0" y2="6" stroke="#586961" stroke-width=".75"/></pattern></defs>'+
    '<path d="'+d+'" fill="url(#contour-hatch)" fill-rule="evenodd" stroke="#33453d" stroke-width="1.5"/></svg>';
  return {svg,span,svgUnitsPerModelUnit:scale};
}

function renderContourProfile(entry,model,direction,mesh) {
  const controls=entry.spec.controls;
  const kind=controls?.['expression-kind'];
  if(expressionKinds.has(kind)&&entry.spec.direction!==direction)throw new Error('主视方向已变更，请重新确认该剖切表达。');
  const cutFrame=contourProfileCut(entry,model,direction);
  if (!cutFrame) throw new Error('工程中的截平面坐标无效。');
  const frame=Object.fromEntries(Object.entries(cutFrame.frame).map(([key,value])=>[key,toVector(value)]));
  const contour=contourAt(mesh,frame,cutFrame.depth);
  if (!contour.loops.length||contour.open.length||!(contour.area>0)) {
    throw new Error('当前切面未形成完整闭合断面，请调整位置后重新保存。');
  }
  const source=profileSource(contour);
  if(!expressionKinds.has(kind))return {...entry,cutFrame,...profileSVG(contour,entry.label),source,area:contour.area};
  const view=DIRECTIONS[controls['expression-view']];
  if(!view)throw new Error('剖切表达的观察方向无效。');
  const fraction=(key,fallback)=>{
    const number=controls[key];
    return Number.isFinite(number)&&number>=0&&number<=1?number:fallback;
  };
  const result=sectionExpressionGeometry(mesh,viewFrame(view.normal),{
    depth:fraction('expression-depth',.5),position:fraction('expression-position',.5),
    center:[fraction('expression-x',.5),fraction('expression-y',.58)],
    size:[fraction('expression-width',.44),fraction('expression-height',.68)],
  });
  const svg=renderSectionExpression(kind,result,{label:entry.label+' '+sectionExpressionNames[kind],showSource:controls['expression-source']===true});
  const svgUnitsPerModelUnit=Number(svg.match(/data-section-expression-scale="([\d.eE+-]+)"/)?.[1]);
  return {...entry,cutFrame,svg,svgUnitsPerModelUnit,source,area:contour.area};
}

export function createContourProfile(entries, input, model, direction) {
  const {id,depth,controls}=input??{};
  const frame=cleanFrame(input?.frame);
  if (!frame||!Number.isFinite(depth)) throw new Error('请先定位一个有效的截平面。');
  const previous=entries.find(entry=>entry.id===id);
  const freeLetter='IJKL'.split('').find(letter=>!entries.some(entry=>entry.label===letter+'–'+letter));
  const label=previous?.label??(freeLetter?freeLetter+'–'+freeLetter:null);
  if (!label) throw new Error('每个工程可保存 4 个移出断面。可更新已有断面，或移除一项后新增。');
  const rotate=inverse[mainDirection(direction)];
  const canonicalFrame=Object.fromEntries(Object.entries(frame).map(([axis,point])=>[axis,rotate(point)]));
  const absoluteDepth=depth+toVector(frame.n).dot(toVector(modelOrigin(model)));
  const entry={kind:'profile',id:previous?.id??crypto.randomUUID(),label,name:profileName(label,controls),
    spec:{frame:canonicalFrame,depth:absoluteDepth,direction:mainDirection(direction),controls:cleanControls(controls)}};
  return renderContourProfile(entry,model,direction,inspectModel(model));
}

export function refreshContourProfiles(entries,model,direction,{changedSource=false}={}) {
  let mesh=null;
  return validateContourProfileList(entries).map(entry=>{
    if (changedSource||entry.requiresReview) return {...entry,requiresReview:true,review:'工程模型已更换，请在当前模型重新定位截平面。'};
    try {
      mesh??=inspectModel(model);
      return renderContourProfile(entry,model,direction,mesh);
    } catch (error) {
      return {...entry,review:error.message||'请复核截平面与当前模型。'};
    }
  });
}
