import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';
import { getProjectionData,parseModel } from '../docs/engine.js';
import { exampleSheet } from '../docs/completion-sheet.js';
import {analyzeLayers,traceCell,oppositeCandidate,withOpposite} from '../docs/completion-layers.js';
import {knownDiagram,targetDiagram,explainCell} from '../docs/completion-layer-panel.js';
import {candidateModel,editableCandidate} from '../docs/completion-model.js';
import {fillSheetProjection} from '../docs/completion-sheet-project.js';
import { detectSheetViews,readSheetView } from '../docs/completion-sheet-core.js';
import { sheetProject } from '../docs/completion-sheet-project.js';

const sample = name => readFile(new URL('../examples/'+name,import.meta.url));
const [step, recess] = await Promise.all(['step.json','recess.json'].map(async name => {
  const source=await sample(name);
  const model=await parseModel(new File([source],name));
  assert.deepEqual(model.sourceDimensions,{l:6,w:6,h:4});
  assert.deepEqual(model.sourceOrientation,{up:'+Z',front:'+Y'});
  model.geometry.dispose();
  return getProjectionData(JSON.parse(source)).views;
}));
function segments(lines,visible) {
  return lines.filter(l=>l.visible===visible).map(({a,b})=>[a.join(','),b.join(',')].sort().join('|')).sort();
}
for (const key of ['front','left']) {
  assert.deepEqual(segments(step[key],true),segments(recess[key],true));
  assert.notDeepEqual(segments(step[key],false),segments(recess[key],false));
}
assert.notDeepEqual(segments(step.top,true),segments(recess.top,true));

// These small published teaching sheets are grayscale PNGs with unfiltered rows.
function decodeSheet(bytes) {
  assert.equal(bytes.readUInt32BE(0),0x89504e47);
  const w=bytes.readUInt32BE(16),h=bytes.readUInt32BE(20);
  assert(w<1024 && h<1024);
  assert.equal(bytes.readUInt16BE(24),0x0800);
  const pieces=[];
  for(let pos=8;pos+12<=bytes.length;){
    const size=bytes.readUInt32BE(pos);
    if(bytes.toString('ascii',pos+4,pos+8)==='IDAT')pieces.push(bytes.subarray(pos+8,pos+8+size));
    pos+=12+size;
  }
  const rows=inflateSync(Buffer.concat(pieces),{maxOutputLength:h*(w+1)});
  assert.equal(rows.length,h*(w+1));
  const rgba=new Uint8ClampedArray(w*h*4).fill(255);
  for(let y=0;y<h;y++) {
    assert.equal(rows[y*(w+1)],0);
    for(let x=0;x<w;x++){
      const p=(y*w+x)*4;
      rgba.fill(rows[y*(w+1)+x+1],p,p+3);
    }
  }
  return {w,h,rgba};
}
function verifySheet({w,h,rgba},target,demo=false){
  const result=detectSheetViews(rgba,w,h);
  assert.equal(result.target,target);
  assert.equal(result.warning,'');
  const views=result.boxes.map(box=>({...readSheetView(rgba,w,h,box,165,false),data:'data:image/png;base64,AA=='}));
  const {doc,inferred,scaled}=sheetProject(target,views,'台阶座');
  assert(!scaled);
  assert(inferred.candidates[0].compatible);
  const analysis=analyzeLayers(doc,inferred);
  if(demo&&target!=='top')assert.ok(analysis.possible.includes(0),'示例含有一定为空的格子');
  if(demo&&target==='left')assert.ok(analysis.required.includes(1),'薄底支座存在必须保留的投影');
  assert.equal(analysis.axis,{front:'y',top:'z',left:'x'}[target]);
  const cell=traceCell(analysis,analysis.first);
  assert.equal(cell.kind,'optional');
  const change=oppositeCandidate(analysis,cell.k,analysis.start);
  assert.ok(change?.compatible);
  const next=withOpposite(inferred,change);
  assert.ok(analyzeLayers(doc,next,next.candidates.length-1));
  assert.ok(editableCandidate(change,doc,'sheet').state.baseVoxels);
  const model=candidateModel(change,doc);
  try{
    const board=fillSheetProjection(doc,change,model);
    assert.equal(board.views[target].modelContour.mask.bits[cell.k],Number(!cell.occupied));
  }finally{model.geometry.dispose();}
  for(const band of analysis.bands){
    const plots=analysis.known.map(k=>knownDiagram(analysis,k,cell,band.s));
    plots.push(targetDiagram(analysis,cell,band.s,true),targetDiagram(analysis,cell,band.s,false));
    for(const plot of plots)assert.doesNotMatch(plot,/NaN|undefined|Infinity/);
    assert.equal(explainCell(analysis,cell,band.s).title,'有多种可能');
  }
  return inferred.candidates[0];
}
await Promise.all([['front-left','top'],['top-left','front'],['front-top','left']].map(async ([name,target])=>{
  verifySheet(decodeSheet(await sample(name+'.png')),target);
}));

// Rasterize the actual in-app demo. The flush left wall must have no seam.
function createPaper(width,height){
  const rgba=new Uint8ClampedArray(width*height*4).fill(255);
  let from,first;
  const ctx={
    fillRect(){},stroke(){},beginPath(){},
    moveTo(x,y){first=from=[x,y];},
    closePath(){this.lineTo(...first);},
    lineTo(x,y){
      const [u,v]=from;
      assert(u===x||v===y);
      const r=Math.floor(this.lineWidth/2);
      for(let j=Math.min(y,v)-r;j<=Math.max(y,v)+r;j++) {
        for(let i=Math.min(x,u)-r;i<=Math.max(x,u)+r;i++) {
          const p=(j*width+i)*4;
          rgba.fill(20,p,p+3);
        }
      }
      from=[x,y];
    }
  };
  return {width,height,w:width,h:height,rgba,getContext:()=>ctx};
}
for(const target of ['left','front'])verifySheet(exampleSheet(createPaper,target),target,true);
const drawing=exampleSheet(createPaper);
const ink=(x,y)=>drawing.rgba[4*(y*drawing.w+x)]<165;
assert(ink(100,158),'front edge visible');
assert(!ink(550,158),'left wall coplanar');
assert(ink(650,158),'left outline visible');
const {bits,grid}=verifySheet(drawing,'top');
const highAt=(x,y)=>bits[((grid.z-1)*grid.y+y)*grid.x+x];
assert(highAt(grid.x-1,0),'left rear raised');
assert(!highAt(0,0) && !highAt(grid.x-1,grid.y-1),'other corners low');
