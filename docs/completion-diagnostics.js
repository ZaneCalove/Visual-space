import {compareAxisOccupancy,contourRegions,entitySignature,knownViews,layoutGrid,rasterizeView,referenceActive,segmentsOf,VIEW_AXES} from './completion-core.js?v=20261130-learning-v22';

export const projectionAxis = {
  x:{name:'长度 X',rule:'长对正'},
  y:{name:'宽度 Y',rule:'宽相等'},
  z:{name:'高度 Z',rule:'高平齐'},
};

function looseOutlineEnds(view) {
  const nodes = new Map();
  for (const entity of view.entities) {
    if (entity.style !== 'solid' || entity.role !== 'outline') continue;
    for (const {a,b} of segmentsOf(entity)) {
      for (const point of [a,b]) {
        const key = point.map(coordinate=>Math.round(coordinate*1e4)).join(',');
        const entry = nodes.get(key) ?? {point,count:0};
        entry.count++;
        nodes.set(key,entry);
      }
    }
  }
  return [...nodes.values()].filter(({count})=>count===1).slice(0,16).map(({point})=>point);
}

function profileFor(d,key,axis,grid) {
  const [u,v]=VIEW_AXES[key];
  const axisIndex=u===axis?0:1;
  const {entities,image,modelContour}=d.views[key];
  const derived=modelContour?.mask && modelContour.signature===entitySignature(entities);
  const raster=referenceActive(d)||derived||Boolean(image?.useMask&&image.mask);
  const mask=rasterizeView(d,key,grid[u],grid[v]);
  const occupied=new Uint8Array(grid[axis]);
  for (let y=0;y<mask.h;y++) for (let x=0;x<mask.w;x++) {
    if (mask.bits[y*mask.w+x]) occupied[axisIndex===0?x:y]=1;
  }
  const stride=d.size[axis]/occupied.length;
  let range;
  if (raster) {
    const first=occupied.indexOf(1);
    if(first!==-1)range=[first*stride,(occupied.lastIndexOf(1)+1)*stride];
  } else {
    const outer=contourRegions(d.views[key]).filter(({role})=>role==='outline');
    let start=Infinity,end=-Infinity;
    for(const {points} of outer) for(const point of points) {
      start=Math.min(start,point[axisIndex]);
      end=Math.max(end,point[axisIndex]);
    }
    if(Number.isFinite(start))range=[start,end];
  }
  const problem=occupied.some(Boolean)?null:mask.ready?'no-samples':image&&!image.useMask?'image':'unclosed';
  const exceedsFrame=Boolean(!raster&&range&&(range[0]<-.0001||range[1]>d.size[axis]+.0001));
  return {key,axisIndex,occupied,range,raster,problem,exceedsFrame,
    endpoints:problem==='unclosed'?looseOutlineEnds(d.views[key]):[]};
}

function occupancyBands(first,second,stride) {
  const bands=[];
  for(let index=0;index<first.occupied.length;index++) {
    if(first.occupied[index]===second.occupied[index])continue;
    const [present,missing]=first.occupied[index]?[first.key,second.key]:[second.key,first.key];
    const previous=bands.at(-1);
    if(previous?.present===present && previous.end===index)previous.end++;
    else bands.push({start:index,end:index+1,present,missing});
  }
  return bands.map(({start,end,...rest})=>({from:start*stride,to:end*stride,...rest}));
}

export function diagnoseKnownViews(doc,resolution=20) {
  const [a,b]=knownViews(doc);
  const axis=VIEW_AXES[a].find(key=>VIEW_AXES[b].includes(key));
  const grid=layoutGrid(doc,resolution);
  const views=[a,b].map(key=>profileFor(doc,key,axis,grid));
  const stride=doc.size[axis]/grid[axis];
  const ready=views.every(({problem})=>!problem);
  const sampled=ready?occupancyBands(...views,stride):[];
  const vector=ready?compareAxisOccupancy(doc,a,b,axis):null;
  const bands=vector?.bands??sampled;
  const comparable=views.every(({range,raster})=>range&&!raster);
  const threshold=Math.max(...Object.values(doc.size))*.012;
  const endpoints=comparable?[0,1].flatMap(i=>{
    const [first,second]=views.map(({range})=>range[i]);
    if(Math.abs(first-second)<threshold)return [];
    return [{from:Math.min(first,second),to:Math.max(first,second),ends:[first,second],side:i===0?'start':'end'}];
  }):[];
  return {axis,views,bands,endpoints,ready,stride,method:vector?'vector':'sampled',samplingMismatch:!!vector&&!bands.length&&sampled.length>0};
}
