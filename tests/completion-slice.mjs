import assert from 'node:assert/strict';
import {KEYS,knownViews,projectedMask,candidateMesh} from '../docs/completion-core.js';
import {analyzeLayers,traceCell,displayCell} from '../docs/completion-layers.js';
import {directions,renderFaces} from '../docs/completion-sheet-viewer.js';
import {sliceSpace,sliceCamera,sliceSurface,pickSlice} from '../docs/completion-slice.js';

// The same non-square working frame contains a notch, empty margins and a
// whole empty layer. Do not center the slice on the occupied voxels.
const grid={x:7,y:5,z:4},size={x:6.3,y:5.8,z:4.5};
const bits=new Uint8Array(grid.x*grid.y*grid.z);
for(let z=0;z<3;z++)for(let y=0;y<5;y++)for(let x=1;x<7;x++){
  if(y===2&&x<4||z===2&&y>=2||x===5&&y===1)continue;
  bits[(z*grid.y+y)*grid.x+x]=1;
}
const count=bits.reduce((a,b)=>a+b,0);
const volume={bits,grid,count,compatible:true};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} ≠ ${b}`);
const width=258,height=207;
const frame=()=>({width,height,data:new Uint8ClampedArray(width*height*4)});
const axes=['x','y','z'];
let picks=0;
for(const target of KEYS){
  const knownMasks=Object.fromEntries(knownViews({target}).map(key=>[key,projectedMask(bits,grid,key)]));
  const study=analyzeLayers({target},{knownMasks,candidates:[{...volume,mask:projectedMask(bits,grid,target)}]});
  const space=sliceSpace(study,size);
  const fixed=sliceCamera(space,...directions[target],width,height);
  const rotated=sliceCamera(space,.891,.64,width,height);
  const full=sliceSurface(space);
  const faceArea=(p,q)=>Math.hypot(...p.map((x,i)=>x-q[i]));
  const area=full.faces.reduce((sum,f)=>sum+faceArea(f.a,f.b)*faceArea(f.a,f.d),0);
  const ref=candidateMesh(volume,size);
  let expected=0;
  for(let i=0;i<ref.length;i+=18){
    const a=ref.slice(i,i+3);
    expected+=faceArea(a,ref.slice(i+3,i+6))*faceArea(a,ref.slice(i+15,i+18));
  }
  assert.ok(Math.abs(area-expected)<.0001);
  for(const band of study.bands){
    const scene=sliceSurface(space,band.s),pixels=frame();
    const depths=renderFaces(scene,0,0,1,pixels,fixed);
    const turned=renderFaces(scene,0,0,1,frame(),rotated);
    assert.equal(!!scene.faces.length,!!band.count);
    let visible=0;
    for(let i=0;i<turned.length;i+=11)if(Number.isFinite(turned[i])){
      const k=pickSlice(space,rotated,band.s,i%width+.5,Math.floor(i/width)+.5,turned[i]);
      assert.equal(band.material[k],1,'任意角度只能点到本层真正有材料的表面');
      visible++;
    }
    assert.equal(Boolean(visible),Boolean(band.count));
    for(let k=0;k<band.material.length;k++){
      const {i,j}=traceCell(study,k);
      const center=space.at(i+.5,j+.5,band.s+.5);
      const zoomed=sliceCamera(space,.42,.6,width,height,center);
      const [focusX,focusY]=zoomed.project(center);
      close(focusX,width/2);close(focusY,height/2);
      assert.equal(pickSlice(space,zoomed,band.s,focusX,focusY,-Infinity),k);
      const [x,y,z]=fixed.project(center);
      const [col,row]=displayCell(target,i,j,study.w,study.h);
      const unit=(x-width/2)/((col+.5-study.w/2)*space.step[space.col]);
      if(Number.isFinite(unit)&&Math.abs(col+.5-study.w/2)>0)close(y,height/2+unit*(row+.5-study.h/2)*space.step[space.row]);
      const index=Math.floor(y)*width+Math.floor(x);
      assert.equal(Number(Number.isFinite(depths[index])),band.material[k]);
      assert.equal(pixels.data[4*index+3],band.material[k]?255:0);
      assert.equal(pickSlice(space,fixed,band.s,Math.floor(x)+.5,Math.floor(y)+.5,depths[index]),k);
      const back=fixed.unproject(x,y,z);
      const other=rotated.unproject(...rotated.project(center));
      center.forEach((value,a)=>{close(value,back[a]);close(value,other[a]);});
      picks++;
    }
    assert.equal(pickSlice(space,fixed,band.s,0,0,-Infinity),null);
    const edge=sliceCamera(space,...directions[study.known[0]],width,height);
    assert.equal(pickSlice(space,edge,band.s,100,100,-Infinity),null);
  }
  for(const [a,b] of Object.values(directions)){
    const f=frame(),depths=renderFaces(full,a,b,1,f);
    assert.ok(depths.some(Number.isFinite));
    assert.ok(f.data.some(v=>v>0));
  }
  assert.equal(space.index,axes.indexOf(study.axis));
}
assert.equal(picks,bits.length*3);
console.log('PASS: slice mesh, visibility, orientation and bidirectional picking across '+picks+' cells.');
