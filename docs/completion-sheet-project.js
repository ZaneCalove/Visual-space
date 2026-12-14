import {newCompletion,knownViews,viewSize,VIEW_AXES,VIEW_NAMES,entitySignature,inferCandidates} from './completion-core.js?v=20261130-learning-v22';
import {modelViewEntities} from './completion-model.js?v=20261130-learning-v22';

export const sheetResolution=20;

// Each image supplies a ratio to the common axis, even if one view was resized.
export function sheetProject(target,views,title){
  const doc=newCompletion();
  doc.target=target;
  doc.title=title.slice(0,80);
  const keys=knownViews(doc);
  const common=VIEW_AXES[keys[0]].find(axis=>VIEW_AXES[keys[1]].includes(axis));
  const ratios={[common]:1};
  const sharedLengths=keys.map((key,index)=>{
    const {w,h}=views[index].box;
    const axes=VIEW_AXES[key];
    const length=axes[0]===common?w:h;
    const other=axes[0]===common?1:0;
    ratios[axes[other]]=[w,h][other]/length;
    return length;
  });
  const spans=Object.values(ratios);
  const scale=Math.max(8/Math.max(...spans),.5/Math.min(...spans));
  if(!Number.isFinite(scale)||Math.max(...spans)*scale>30.00001){
    throw new Error('两个框的长宽比例相差过大。请检查视图类型，框住每幅完整的图形。');
  }
  for(const axis of Object.keys(doc.size))doc.size[axis]=Number((ratios[axis]*scale).toFixed(4));
  keys.forEach((key,index)=>{
    const [w,h]=viewSize(doc,key);
    const {data,mask}=views[index];
    doc.views[key].image={data,mask,useMask:true,w,h,u:0,v:0,opacity:.65};
  });
  const inferred=inferCandidates(doc,sheetResolution);
  if(!inferred.candidates[0]?.compatible||!inferred.candidates[0].count){
    throw new Error(`${VIEW_NAMES[keys[0]]}和${VIEW_NAMES[keys[1]]}的轮廓无法对齐。请检查是否选对视图，框内应包含完整外边线。`);
  }
  const scaled=Math.min(...sharedLengths)<Math.max(...sharedLengths)*.88;
  return {doc,inferred,scaled};
}

export function fillSheetProjection(doc,candidate,model){
  // candidateModel translates its bounding box to zero. Restore the original
  // position if sampling has removed a very thin end of the silhouette.
  const {grid,bits}=candidate;
  const minimum=[grid.x,grid.y,grid.z];
  for(let i=0;i<bits.length;i++){
    if(!bits[i])continue;
    minimum[0]=Math.min(minimum[0],i%grid.x);
    minimum[1]=Math.min(minimum[1],Math.floor(i/grid.x)%grid.y);
    minimum[2]=Math.min(minimum[2],Math.floor(i/(grid.x*grid.y)));
  }
  const origin=['x','y','z'].map((axis,i)=>minimum[i]*doc.size[axis]/grid[axis]);
  const entities=modelViewEntities({...model,origin},doc.target);
  if(entities.length>3000)throw new Error('这张图的细碎线段过多，请重新框选，尽量避开文字和标注。');
  const {w,h,bits:projected}=candidate.mask;
  const modelContour={signature:entitySignature(entities),mask:{w,h,bits:Array.from(projected)}};
  return {...doc,views:{...doc.views,[doc.target]:{image:null,entities,modelContour}}};
}
