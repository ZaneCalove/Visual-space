import assert from 'node:assert/strict';
import {readDemoAddress,measureAddress,unfoldAddress} from '../docs/demo-links.js';
import {controlExamples,measurementPlanes} from '../docs/line-measure.js';
import {cleanBookmarks,studyTarget,searchStudy} from '../docs/study-index.js';

const saved=[];
for(const [i,{a,b}] of controlExamples.entries()){
  for(const {id} of measurementPlanes)for(const step of [1,2,3])for(const next of [0,1]){
    const address=measureAddress([a,b],id,step,next);
    const info=studyTarget(address);
    assert.equal(info.address,address);
    if(i===0&&id==='top'&&step===3&&next===1){
      assert.equal(address,'measure');continue;
    }
    const s=readDemoAddress(address);
    assert.equal(s.step,step);assert.equal(s.plane,id);
    assert.deepEqual(s.pair,[a,b]);assert.equal(s.selected,next);
    assert.equal(s.kind,'measure');assert.equal(info.title,s.title);
    const viewed=measureAddress([a,b],id,step,next,true);
    assert.equal(readDemoAddress(viewed)?.auxiliary,true);
    saved.push(address);
  }
}
for(const x of [0,1e-8,Math.PI,8]){
  const pair=[{x,y:0,z:1.75},{x:8,y:12,z:7.5}];
  const address=measureAddress(pair,'left',1);
  assert.deepEqual(readDemoAddress(address).pair,pair);
  assert.equal(studyTarget(address).kind,'tools');
  saved.push(address);
}
for(let progress=0;progress<=220;progress++){
  for(let flags=0;flags<8;flags++){
    const y=(progress%9+4)/4,azimuth=8+progress%68,elevation=8+progress%61;
    const state={progress,y,azimuth,elevation,tracking:!!(flags&1),hidden:!!(flags&2),showBody:!!(flags&4)};
    const address=unfoldAddress(state),s=readDemoAddress(address);
    assert.ok(s,address);
    for(const [key,value] of Object.entries(state))assert.equal(s[key],value);
    if(progress===100&&flags===7)saved.push(address);
  }
}
const Default={y:2,progress:0,azimuth:34,elevation:27,tracking:true,hidden:true,showBody:true};
assert.equal(unfoldAddress(Default),'unfold');
assert.equal(unfoldAddress({...Default,y:2.25,progress:100}),'unfold/100/2.25');
const bad=['unfold/220/2/34,27,8','unfold/221/2','unfold/0/2','unfold/-1/2','unfold/2/4','unfold/4/1.23',
  'unfold/1/2/75,69,5','unfold/1/2/20,25,7/label','unfold/12/2.5?extra=true','unfold/0/2/NaN,0,1',
  'measure/slope/top/3','measure/1,2,3_1,2,3/top/2/aux','measure/<svg>/top/3','measure/vertical/right/3','measure/slope/top/9',
  'measure/project/top/1','measure/diagonal/top/2/zzz','measure/-1,0,1_0,0,1/top/1',
  'measure/0,0,0_8,12,7.51/front/1','measure/0,0,0_8,Infinity,7.5/top/3','measure/0,0,0_8,12,7.5/left/1/ignored',
  'measure/'+('a'.repeat(300))+'/left/1'];
for(const s of bad){
  assert.equal(readDemoAddress(s),null,s);
  assert.equal(studyTarget(s),null,s);
}
assert.deepEqual(cleanBookmarks([...saved,...bad,saved[0]]),saved);
assert.ok(searchStudy('斜面对角线',[saved.find(s=>s.startsWith('measure/diagonal/'))]).pins.length>0);
