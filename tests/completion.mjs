import assert from 'node:assert/strict';
import {newCompletion,inferCandidates,maskToEntities,checkThreeSilhouettes,rasterizeView,extractImageMask,validateCompletion,referenceActive,gradeReference,extentCheck} from '../docs/completion-core.js';
import {diagnoseKnownViews} from '../docs/completion-diagnostics.js';
import {renderCompletionBoard} from '../docs/completion-board.js';
const rect=(u,v,role='outline')=>({id:'rect',type:'rect',points:[[0,0],[u,v]],style:'solid',role});
for(const target of ['front','top','left']){const d=newCompletion();d.size={x:4,y:2,z:3};d.target=target;const sizes={front:[4,3],top:[4,2],left:[2,3]};for(const k of ['front','top','left'])if(k!==target)d.views[k].entities=[rect(...sizes[k])];const result=inferCandidates(d,16);assert.equal(result.ambiguous,true);assert.equal(result.candidates.length,3);assert.ok(result.candidates.every(c=>c.compatible&&c.components===1));for(const c of result.candidates){d.views[target].entities=maskToEntities(c.mask,sizes[target]);const check=checkThreeSilhouettes(d,16);assert.equal(check.compatible,true,`${target}/${c.name}`);}assert.ok(extentCheck(d).every(r=>r.ok));}
const bad=newCompletion();bad.size={x:4,y:2,z:3};bad.views.front.entities=[rect(4,3)];bad.views.left.entities=[rect(2,2)];assert.ok(inferCandidates(bad,16).candidates.every(c=>!c.compatible));assert.equal(extentCheck(bad).find(r=>r.label==='高平齐').ok,false);
const open=newCompletion();open.views.front.entities=[{id:'open',type:'line',points:[[0,0],[4,3]],style:'solid',role:'outline'}];open.views.left.entities=[rect(3,3)];assert.throws(()=>inferCandidates(open));
const loop=newCompletion();loop.size={x:4,y:4,z:4};loop.views.front.entities=[[[0,0],[4,0]],[[4,0],[4,4]],[[4,4],[0,4]],[[0,4],[0,0]]].map((points,i)=>({id:'l'+i,type:'line',points,style:'solid',role:'outline'}));assert.equal(rasterizeView(loop,'front',12,12).bits.reduce((s,v)=>s+v,0),144);
const ring=newCompletion();ring.size={x:4,y:4,z:4};ring.views.front.entities=[{id:'outer',type:'circle',points:[[2,2],[4,2]],style:'solid',role:'outline'},{id:'inner',type:'circle',points:[[2,2],[3,2]],style:'solid',role:'hole'}];const m=rasterizeView(ring,'front',24,24);assert.equal(m.bits[12*24+12],0);assert.equal(m.bits[12*24+22],1);assert.ok(maskToEntities(m,[4,4]).some(e=>e.role==='hole'));
const rgba=new Uint8ClampedArray(32*32*4).fill(255);for(let x=6;x<=25;x++)for(const y of [8,23])for(let c=0;c<3;c++)rgba[(y*32+x)*4+c]=0;for(let y=8;y<=23;y++)for(const x of [6,25])for(let c=0;c<3;c++)rgba[(y*32+x)*4+c]=0;const im=extractImageMask(rgba,32,32);assert.equal(im.bits[16*32+16],1);assert.equal(im.bits[0],0);
const ref=newCompletion();ref.size={x:4,y:2,z:3};ref.views.front.entities=[rect(4,3)];ref.views.left.entities=[rect(2,3)];ref.reference={name:'长方体',views:{front:[rect(4,3)],top:[rect(4,2)],left:[rect(2,3)]},masks:Object.fromEntries(['front','top','left'].map(k=>[k,{w:2,h:2,bits:[1,1,1,1]}]))};assert.equal(referenceActive(ref),true);assert.equal(gradeReference(ref).coverage,0);ref.views.top.entities=[rect(4,2)];assert.equal(gradeReference(ref).passed,true);ref.views.top.entities[0].style='hidden';assert.ok(gradeReference(ref).wrongStyle>0);ref.views.front.entities[0].points[1][0]=3;assert.equal(referenceActive(ref),false);
assert.equal(validateCompletion(JSON.parse(JSON.stringify(ref))).target,'top');assert.throws(()=>validateCompletion({...newCompletion(),views:{front:{entities:[],image:{data:'javascript:bad'}}}}));

const projectedAxes={front:['x','z'],top:['x','y'],left:['y','z']};
for(const [target,axis] of [['front','y'],['top','z'],['left','x']]) {
 const d=newCompletion();
 d.target=target;
 const [first,second]=Object.keys(d.views).filter(key=>key!==target);
 const dims=projectedAxes[second].map(key=>key===axis?3:6);
 d.views[first].entities=[rect(6,6)];
 d.views[second].entities=[rect(...dims)];
 const diagnosis=diagnoseKnownViews(d,12);
 assert.equal(diagnosis.axis,axis);
 assert.deepEqual(diagnosis.bands,[{from:3,to:6,present:first,missing:second}]);
 assert.deepEqual(diagnosis.views.map(({range})=>range),[[0,6],[0,3]]);
 const svg=renderCompletionBoard(d,{diagnosis,diagnosisIndex:0});
 assert.match(svg,new RegExp(`data-complete-diagnosis-view="${first}"[^>]*><rect data-complete-band="present"`));
 assert.match(svg,new RegExp(`data-complete-diagnosis-view="${second}"[^>]*><rect data-complete-band="missing"`));
 assert.doesNotMatch(svg,new RegExp(`data-complete-diagnosis-view="${target}"`));
 const zoomed=renderCompletionBoard(d,{diagnosis,diagnosisIndex:0,singleView:second});
 assert.match(zoomed,/data-complete-band="missing"/);
 assert.doesNotMatch(zoomed,/data-complete-band="present"/);
 d.views[second].entities=[rect(6,6)];
 const repaired=diagnoseKnownViews(d,12);
 assert.equal(repaired.ready,true);
 assert.deepEqual(repaired.bands,[]);
 assert.deepEqual(repaired.endpoints,[]);
}

const equalExtents=newCompletion();
equalExtents.views.front.entities=[rect(6,6)];
equalExtents.views.left.entities=[rect(6,6,'outline'),{...rect(6,4,'hole'),points:[[0,2],[6,4]],id:'slot'}];
assert.deepEqual(diagnoseKnownViews(equalExtents,12).bands,[{from:2,to:4,present:'front',missing:'left'}]);
const smallMismatch=newCompletion();
smallMismatch.views.front.entities=[rect(6,6)];
smallMismatch.views.left.entities=[rect(6,5.9)];
const exact=diagnoseKnownViews(smallMismatch,12);
assert.deepEqual(exact.bands,[{from:5.9,to:6,present:'front',missing:'left'}]);
assert.deepEqual(exact.endpoints.map(({ends})=>ends),[[6,5.9]]);

const narrowGap=newCompletion();
narrowGap.size={x:30,y:30,z:30};
narrowGap.views.front.entities=[rect(30,1.2),{...rect(30,30),points:[[0,1.3],[30,30]]}];
narrowGap.views.left.entities=[rect(30,30)];
narrowGap.views.top.entities=[rect(30,30)];
for (const precision of [12,20,32]) {
 const diagnostic=diagnoseKnownViews(narrowGap,precision);
 assert.equal(diagnostic.method,'vector');
 assert.deepEqual(diagnostic.bands,[{from:1.2,to:1.3,present:'left',missing:'front'}]);
 assert.equal(inferCandidates(narrowGap,precision).candidates.every(c=>!c.compatible),true);
 const check=checkThreeSilhouettes(narrowGap,precision);
 assert.equal(check.compatible,false);
 assert.deepEqual(check.conflicts,[{axis:'z',bands:diagnostic.bands}]);
}
const thinOrthogonalCut=structuredClone(narrowGap);
thinOrthogonalCut.views.front.entities=[rect(30,30),{...rect(30,1.3,'hole'),points:[[0,1.2],[30,1.3]]}];
assert.deepEqual(diagnoseKnownViews(thinOrthogonalCut,20).bands,diagnoseKnownViews(narrowGap,20).bands);
const sampledRoundHole=structuredClone(narrowGap);
sampledRoundHole.views.front.entities=[rect(30,30),{id:'round-hole',type:'circle',points:[[5,5],[5.3,5]],style:'solid',role:'hole'}];
assert.equal(diagnoseKnownViews(sampledRoundHole,20).method,'sampled');
const openDiagnosis=diagnoseKnownViews(open,12);
assert.equal(openDiagnosis.ready,false);
assert.deepEqual(openDiagnosis.views[0].endpoints,[[0,0],[4,3]]);
assert.match(renderCompletionBoard(open,{diagnosis:openDiagnosis,diagnosisIndex:0}),/data-complete-diagnosis-view="front"/);
const badImage=newCompletion();
badImage.views.front.image={u:0,v:0,w:6,h:6,useMask:false,mask:null};
assert.equal(diagnoseKnownViews(badImage,12).views[0].problem,'image');
console.log('PASS: source diagnostics mark shared X/Y/Z mismatch on both known views, exact sub-grid gaps with equal outer bounds, unclosed endpoints, and active-view filtering.');
console.log('PASS: three view-pair combinations, multiple compatible candidates, independent completion checks, contradictory input, open contour rejection, line-loop recognition, holes, image contours, exact reference grading and project validation.');
