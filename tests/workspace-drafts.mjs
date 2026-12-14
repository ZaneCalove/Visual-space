import assert from 'node:assert/strict';
import {createWorkspaceDraftWriter,workspaceDraftKind,workspaceDraftKeys,workspaceDraftIndexKey,workspaceDrafts} from '../docs/workspace-drafts.js';
import {restoreSiteDrafts} from '../docs/site-backup.js';

const storage=()=>{
  const values=new Map();
  return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
};
const store=storage();
globalThis.localStorage=store;
const builder={name:'默认形体',cells:[]};
const builderWriter=createWorkspaceDraftWriter('builder',builder,store);
builderWriter(builder,'blocks');
assert.equal(workspaceDrafts(store).length,0,'opening an untouched workspace does not create a recent draft');
const edited={name:'课堂支架',cells:[[0,0,0]]};
builderWriter(edited,'region');
const builderDraft=workspaceDrafts(store)[0];
assert.deepEqual({...builderDraft,at:0},{kind:'builder',title:'课堂支架',label:'模型定制草稿',address:'builder/draft',panel:'region',at:0});
assert.ok(builderDraft.at>0);
builderWriter(edited,'library');
assert.deepEqual(workspaceDrafts(store)[0],builderDraft,'a passive render does not replace the editing position');

const completion={title:'斜面补图',target:'top'};
createWorkspaceDraftWriter('completion',{title:'新题'},store)(completion,'left');
createWorkspaceDraftWriter('intersection',{title:'新场景'},store)({title:'两圆柱相交'},'boolean');
createWorkspaceDraftWriter('intersectionInput',{title:'新题图'},store)({title:'自绘三视图'},'top');
assert.equal(workspaceDrafts(store).length,4);
assert.equal(workspaceDraftKind('intersection/draft/input'),'intersectionInput');
assert.equal(workspaceDraftKind('intersection/draft/unrecognized'),null);

const saved=[workspaceDraftIndexKey,...Object.values(workspaceDraftKeys)].map(key=>({key,data:store.getItem(key)}));
const next=storage();
globalThis.localStorage=next;
next.setItem(workspaceDraftKeys.completion,JSON.stringify({title:'本机补图'}));
await restoreSiteDrafts(saved);
const items=Object.fromEntries(workspaceDrafts(next).map(draft=>[draft.kind,draft]));
assert.equal(items.builder.panel,'region');
assert.equal(items.intersectionInput.panel,'top');
assert.equal(items.completion.title,'本机补图');
assert.equal(items.completion.at,0,'timestamp never describes an unrelated local draft');
await restoreSiteDrafts(saved,{replace:true});
assert.equal(workspaceDrafts(next).find(draft=>draft.kind==='completion').panel,'left');

console.log('PASS: meaningful workspace saves, exact draft routes and panels, and content-matched backup metadata.');
