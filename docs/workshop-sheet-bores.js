import {svgLine} from './workshop-sheet-core.js?v=20261202-v28';

const project={
  front:([x,,z])=>[-x,-z],
  top:([x,y])=>[-x,y],
  left:([,y,z])=>[y,-z],
};
const vector=value=>Array.isArray(value)&&value.length===3&&value.every(Number.isFinite);
const dot=(a,b)=>a.reduce((sum,value,index)=>sum+value*b[index],0);
const along=(point,direction,distance)=>point.map((value,index)=>value+direction[index]*distance);
const positive=value=>Number.isFinite(value)&&value>1e-7;

function knownAxis(entry) {
  if(!vector(entry?.point)||!vector(entry.direction)||!positive(entry.radius)||!positive(entry.depth))return null;
  const magnitude=Math.hypot(...entry.direction);
  if(!positive(magnitude))return null;
  return {...entry,direction:entry.direction.map(value=>value/magnitude)};
}

function matchesBore(axis,feature) {
  if(Math.abs(dot(axis.direction,feature.direction))<1-1e-6)return false;
  const delta=axis.point.map((value,index)=>value-feature.point[index]);
  const shift=dot(delta,feature.direction);
  const distance=Math.hypot(...along(delta,feature.direction,-shift));
  const tolerance=Math.max(1e-5,feature.radius*1e-5);
  return distance<=tolerance&&Math.abs(shift)<=(axis.depth+feature.depth)/2+tolerance;
}

export function sheetBoreCenterlines(axes,holes,layout) {
  const measured=(axes??[]).filter(axis=>axis?.kind==='hole').map(knownAxis);
  const valid=measured.filter(Boolean);
  let unresolved=0;
  for(const hole of (holes??[])) {
    if(hole.uncertainDepth)continue;
    const direction=vector(hole.direction)?Math.hypot(...hole.direction):0;
    const point=vector(hole.entry)&&positive(direction)&&positive(hole.depth)
      ?along(hole.entry,hole.direction,hole.depth/direction/2):null;
    const candidate=knownAxis({point,direction:hole.direction,radius:hole.diameter/2,depth:hole.depth});
    if(!candidate){unresolved++;continue;}
    if(!valid.some(axis=>matchesBore(axis,candidate)))valid.push(candidate);
  }
  if(!holes?.length)unresolved+=measured.length-valid.length;
  if(!valid.length)return {markup:'',unresolved};
  const style='stroke="#455e54" stroke-width=".22" stroke-dasharray="3.7 1 .55 1"';
  const pad=1.6/layout.scale;
  const strokes=[];
  for(const [view,map] of Object.entries(project)) {
    const lines=new Map(),centers=new Map();
    const draw=(a,b)=>{
      const key=[a,b].map(point=>point.map(value=>value.toFixed(6)).join(',')).sort().join('/');
      lines.set(key,svgLine(layout.point(view,a),layout.point(view,b),style+` data-sheet-bore-view="${view}"`));
    };
    for(const {point,direction,radius,depth} of valid) {
      const delta=map(direction);
      const length=Math.hypot(...delta);
      if(length<1e-6){
        const center=map(point),key=center.map(value=>value.toFixed(6)).join(',');
        const previous=centers.get(key);
        if(!previous||previous.radius<radius)centers.set(key,{center,radius});
      }else{
        const center=map(point),axis=delta.map(value=>value/length),extent=depth*length/2+pad;
        draw(along(center,axis,-extent),along(center,axis,extent));
      }
    }
    for(const {center,radius} of centers.values()) {
      const end=radius+pad;
      draw(along(center,[1,0],-end),along(center,[1,0],end));
      draw(along(center,[0,1],-end),along(center,[0,1],end));
    }
    strokes.push(...lines.values());
  }
  return {markup:`<g data-sheet-bore-centerlines="true" aria-label="圆孔轴线与圆心线">${strokes.join('')}</g>`,unresolved};
}
