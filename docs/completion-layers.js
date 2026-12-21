import {VIEW_AXES,knownViews,projectedMask,countComponents} from './completion-core.js?v=20261130-learning-v22';

// Mask and voxel coordinates are mathematical X (left), Y (front), Z (up).
// Only the display transform reverses X on paper and Z on the screen.
export function displayCell(view,i,j,w,h){
  return [view==='left'?i:w-1-i,view==='top'?j:h-1-j];
}
export function layerIndex(grid,coord){
  return (coord.z*grid.y+coord.y)*grid.x+coord.x;
}
function matchesKnown(bits,grid,known,masks){
  return known.every(key=>{
    const mask=projectedMask(bits,grid,key),expected=masks[key];
    return mask.w===expected.w&&mask.h===expected.h&&mask.bits.every((bit,i)=>bit===expected.bits[i]);
  });
}
const range=n=>Array.from({length:n},(_,i)=>i);
const nearest=(array,n)=>array.reduce((best,k)=>Math.abs(k-n)<Math.abs(best-n)?k:best);

// At a fixed shared coordinate, a filled cell in each of the two known
// projections defines a row and a column. Every admissible choice is an
// edge cover of their complete bipartite graph. A particular crossing is
// forced exactly when at least one side has a single possible coordinate.
// This statement is per cell, before any connectivity or drafting constraints.
export function analyzeLayers(doc,inferred,chosen=0){
  const candidate=inferred?.candidates?.[chosen],key=doc?.target;
  if(!candidate?.compatible||!candidate.count||!inferred.knownMasks||!Object.hasOwn(VIEW_AXES,key))return null;
  const {bits,grid,mask}=candidate,known=knownViews(doc),masks=inferred.knownMasks;
  const [u,v]=VIEW_AXES[key],axis=['x','y','z'].find(a=>a!==u&&a!==v);
  if(!known.every(k=>masks[k]?.bits)||!matchesKnown(bits,grid,known,masks))return null;
  const uKey=known.find(k=>VIEW_AXES[k].includes(u)),vKey=known.find(k=>VIEW_AXES[k].includes(v));
  const w=grid[u],h=grid[v],length=grid[axis],area=w*h;
  const possible=new Uint8Array(area),required=new Uint8Array(area);
  const offset=(i,j,s)=>layerIndex(grid,{[u]:i,[v]:j,[axis]:s});
  function indices(view,variable,s){
    const [a,b]=VIEW_AXES[view];
    return range(grid[variable]).filter(k=>{
      const p={[axis]:s,[variable]:k};
      return masks[view].bits[p[b]*grid[a]+p[a]]===1;
    });
  }
  const bands=range(length).map(s=>{
    const cols=indices(uKey,u,s),rows=indices(vKey,v,s);
    const forced=cols.length===1||rows.length===1;
    const allowed=new Uint8Array(area),material=new Uint8Array(area);
    let count=0;
    for(const i of cols)for(const j of rows){
      const k=j*w+i;
      allowed[k]=1;
      possible[k]=1;
      if(forced)required[k]=1;
      if(bits[offset(i,j,s)]){material[k]=1;count++;}
    }
    return {s,cols,rows,forced,allowed,material,count};
  });
  const occupied=mask.bits;
  const cells=range(area).filter(k=>possible[k]);
  if(!cells.length)return null;
  const defaults=cells.filter(k=>!required[k]);
  const center=k=>Math.hypot((k%w+.5)/w-.5,(Math.floor(k/w)+.5)/h-.5);
  const first=(defaults.length?defaults:cells).reduce((a,b)=>center(a)<=center(b)?a:b);
  const initial=bands.filter(b=>b.material[first]).at(-1)??bands.find(b=>b.allowed[first]);
  return {key,known,axis,u,v,uKey,vKey,grid,w,h,bands,offset,masks,possible,required,occupied,candidate,first,start:initial.s};
}

export function traceCell(study,k){
  if(!study||!Number.isInteger(k)||k<0||k>=study.w*study.h)return null;
  const {w,possible,required,occupied,bands}=study;
  const support=[],solid=[];
  for(const b of bands){
    if(b.allowed[k])support.push(b.s);
    if(b.material[k])solid.push(b.s);
  }
  const cause=bands.find(b=>b.forced&&b.allowed[k]);
  return {k,i:k%w,j:Math.floor(k/w),support,solid,occupied:!!occupied[k],cause,
    kind:!possible[k]?'outside':required[k]?'required':'optional'};
}

// Exhibit the opposite occupancy for exactly the selected ray. If deleting it
// leaves an empty required row or column, connect that row/column elsewhere.
// No grid from the original solution is changed. Verify both masks bit by bit.
export function oppositeCandidate(study,k,s){
  const cell=traceCell(study,k);
  if(!cell||cell.kind!=='optional')return null;
  const {i,j,solid,support,occupied}=cell;
  const {candidate,grid,offset,known,masks,key,bands}=study;
  const bits=candidate.bits.slice();
  if(occupied){
    for(const layer of solid){
      const {cols,rows}=bands[layer];
      bits[offset(i,j,layer)]=0;
      if(!cols.some(x=>bits[offset(x,j,layer)])){
        const x=nearest(cols.filter(x=>x!==i),i);
        bits[offset(x,j,layer)]=1;
      }
      if(!rows.some(y=>bits[offset(i,y,layer)])){
        const y=nearest(rows.filter(y=>y!==j),j);
        bits[offset(i,y,layer)]=1;
      }
    }
  }else{
    const layer=nearest(support,Number.isInteger(s)?s:study.start);
    bits[offset(i,j,layer)]=1;
  }
  if(!matchesKnown(bits,grid,known,masks))return null;
  const mask=projectedMask(bits,grid,key);
  if(Boolean(mask.bits[k])===occupied)return null;
  const changedCells=mask.bits.reduce((sum,bit,index)=>sum+Number(bit!==study.occupied[index]),0);
  return {bits,grid,mask,name:'单格对照体',compatible:true,coverage:100,changedCells,
    count:bits.reduce((total,n)=>total+n,0),components:countComponents(bits,grid),
    signature:mask.bits.join(''),comparison:true};
}

export function withOpposite(inferred,candidate){
  const originals=inferred.candidates.filter(item=>!item.comparison);
  return {...inferred,ambiguous:true,candidates:[...originals,candidate]};
}
