import assert from 'node:assert/strict';
import {KEYS,knownViews,VIEW_AXES,projectedMask} from '../docs/completion-core.js';
import {analyzeLayers,traceCell,displayCell,oppositeCandidate,withOpposite} from '../docs/completion-layers.js';

// Independent brute-force oracle. Group all 255 nonempty 2×2×2 solids by
// their known silhouettes. Test every third-view cell against the whole group.
function maskOf(bits,n,key){
  const [a,b]=VIEW_AXES[key],w=n[a],h=n[b],out=Array(w*h).fill(0);
  let index=0;
  for(let z=0;z<n.z;z++)for(let y=0;y<n.y;y++)for(let x=0;x<n.x;x++){
    const p={x,y,z};
    if(bits[index++])out[p[a]+p[b]*w]=1;
  }
  return {w,h,bits:out};
}
let checked=0;
for(const target of KEYS){
  const doc={target},known=knownViews(doc),grid={x:2,y:2,z:2},groups=new Map();
  for(let i=1;i<256;i++){
    const bits=Uint8Array.from({length:8},(_,j)=>(i>>j)&1);
    const masks=Object.fromEntries(known.map(k=>[k,maskOf(bits,grid,k)]));
    const id=JSON.stringify(masks);
    if(!groups.has(id))groups.set(id,[]);
    const mask=maskOf(bits,grid,target);
    groups.get(id).push({bits,grid,mask,compatible:true,count:bits.reduce((n,v)=>n+v,0)});
  }
  for(const [id,group] of groups){
    const knownMasks=JSON.parse(id);
    for(const c of group){
      const source=c.bits.slice();
      const result={candidates:[c],knownMasks};
      const analysis=analyzeLayers(doc,result);
      assert.ok(analysis);
      assert.deepEqual(Array.from(projectedMask(c.bits,grid,target).bits),c.mask.bits);
      assert.equal(analysis.bands.reduce((n,b)=>n+b.count,0),c.count);
      for(let k=0;k<4;k++){
        const cell=traceCell(analysis,k);
        const a=group.some(item=>item.mask.bits[k]===1);
        const b=group.every(item=>item.mask.bits[k]===1);
        assert.equal(cell.kind,!a?'outside':b?'required':'optional');
        const next=oppositeCandidate(analysis,k,0);
        if(cell.kind==='optional'){
          assert.ok(next?.compatible);
          assert.notEqual(next.mask.bits[k],c.mask.bits[k]);
          assert.equal(next.changedCells,c.mask.bits.filter((bit,index)=>next.mask.bits[index]!==bit).length);
          for(const key of known)assert.deepEqual(maskOf(next.bits,grid,key),knownMasks[key]);
          const changed=withOpposite(result,next);
          assert.equal(withOpposite(changed,next).candidates.length,2);
          assert.equal(result.candidates.length,1);
          assert.ok(analyzeLayers(doc,changed,1));
        }else assert.equal(next,null);
        checked++;
      }
      assert.deepEqual(c.bits,source);
    }
  }
}
assert.equal(checked,3060);
assert.equal(analyzeLayers({target:'top'},{candidates:[{compatible:false}]}),null);
assert.deepEqual(displayCell('front',0,1,8,6),[7,4]);
assert.deepEqual(displayCell('top',0,1,8,6),[7,1]);
assert.deepEqual(displayCell('left',0,1,8,6),[0,4]);
for(const key of KEYS)for(let i=0;i<7;i++)for(let j=0;j<4;j++){
  assert.deepEqual(displayCell(key,...displayCell(key,i,j,7,4),7,4),[i,j]);
}
console.log('PASS: '+checked+' occupancy classifications across all non-empty 2×2×2 solids and all known view pairs.');
