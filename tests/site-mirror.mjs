import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createMirror,parseManifest,checkPacket } from '../bridge/mirror.mjs';
import { previousAssets } from '../scripts/retain-release.mjs';

const source='https://zanecalove.github.io/Visual-space/';
const host='https://workshop.example/';
const demo={'index.html':'备用站点','app.js':'backup'};
const state=new Map();
let seq=0, time=100000, reads=0;
const bucket={
  async get(key,{range}={}){
    const item=state.get(key);
    if(!item)return null;
    const buf=range?item.body.subarray(range.offset,range.offset+range.length):item.body;
    return {etag:item.etag,body:new Response(buf).body,json:async()=>JSON.parse(buf.toString('utf8'))};
  },
  async put(key,body,{onlyIf}={}){
    const old=state.get(key);
    if(onlyIf && (onlyIf.etagMatches?old?.etag!==onlyIf.etagMatches:old)) return null;
    state.set(key,{body:Buffer.from(body),etag:String(++seq)});
    return {etag:String(seq)};
  },
  async delete(keys){for(const key of keys)state.delete(key);}
};
function build(n){
  const revision=n.toString(16).padStart(40,'0');
  const files={'app.js':'console.log("中文课件'+n+'")','index.html':'<meta name="visual-workshop-build" content="'+revision+'"><link href="./r/'+revision+'/workshop.css"><script src="./r/'+revision+'/app.js"></script>',
    'vendor/LICENSE-csg.txt':'许可','vendor/LICENSE-three.txt':'许可','workshop.css':'body { color: #234; }'};
  const packet=Buffer.from(Object.values(files).join(''));
  const release={format:1,repository:'ZaneCalove/Visual-space',revision,sequence:n,sha256:createHash('sha256').update(packet).digest('hex'),
    files:Object.fromEntries(Object.entries(files).map(([name,value])=>[name,Buffer.byteLength(value)]))};
  return {files,packet,release};
}
let live=build(1);
const fetcher=async(url,options)=>{
  reads++;
  assert(url.startsWith(source) && !url.includes('private'));
  assert.equal(options.redirect,'manual');
  assert.deepEqual(Object.keys(options.headers).sort(),['Accept','Cache-Control']);
  if (!live) return new Response('temporary failure',{status:502});
  if (url.startsWith(source+'release.json?period=')) return Response.json(live.release);
  assert.equal(url,source+'sync/'+live.release.revision+'.bin');
  return new Response(live.packet);
};
const fresh=()=>createMirror(demo,{fetcher,now:()=>time});
let worker=fresh();
const call=(path,method='GET',env={RELEASES:bucket})=>worker.fetch(new Request(host+path,{method,headers:{cookie:'private',authorization:'private'}}),env);
const info=async()=> (await call('release.json?dontForward=private')).json();
const asset=(id,path)=>'r/'+id+'/'+path;

assert.equal((await call('release.json','POST')).status,405);
assert.equal((await call('server/index.mjs')).status,404);
assert.equal((await call('private.env')).status,404);
assert.equal((await call('..%2findex.html')).status,404);
assert.equal(reads,0);
assert.equal(await (await call('','GET',{})).text(),demo['index.html']);
const first=await info();
assert.equal(first.revision,live.release.revision);
assert.equal(await (await call('')).text(),live.files['index.html']);
for(const [key,value] of Object.entries(live.files)){
  const r=await call(asset(first.revision,key)+'?ignored=1');
  assert.equal(r.status,200);
  assert.equal(await r.text(),value);
  assert.match(r.headers.get('cache-control'),/immutable/);
}
assert.equal(reads,2);
assert.equal(await (await call(asset(first.revision,'app.js'),'HEAD')).text(),'');
assert.equal((await call(asset('e'.repeat(40),'app.js'))).status,404);
assert.equal((await call(asset(first.revision,'absent.css'))).status,404);
assert.equal((await call(asset('builtin','app.js'))).headers.get('x-workshop-source'),'backup');

const warnings=[];
const originalWarn=console.warn;
try{
  console.warn=(...args)=>warnings.push(args);
  live=build(2);
  live.packet[0]^=1;
  time+=70000;
  assert.equal((await info()).revision,first.revision);
  const redirected=createMirror(demo,{fetcher:async()=>Response.redirect('https://example.org/',302),now:()=>time});
  const blocked=await redirected.fetch(new Request(host+'release.json'),{RELEASES:bucket});
  assert.equal((await blocked.json()).revision,first.revision);
  live=null;
  time+=70000;
  worker=fresh();
  assert.equal((await info()).revision,first.revision);
  assert.equal(warnings.length,3);
}finally{console.warn=originalWarn;}
live=build(2);
time+=70000;
assert.equal((await info()).revision,live.release.revision);
assert.equal(await (await call(asset(first.revision,'app.js'))).text(),build(1).files['app.js']);
live=build(1);
time+=70000;
assert.equal((await info()).sequence,2);
const invalid=build(3).release;
invalid.files['../app.js']=12;
assert.throws(()=>parseManifest(invalid));
assert.throws(()=>parseManifest({...first,repository:'someone/else'}));
await assert.rejects(checkPacket(parseManifest(first),new Uint8Array(0)));
for(let n=3;n<=8;n++){
  live=build(n);time+=70000;
  assert.equal((await info()).sequence,n);
}
assert.equal(state.size,11);
assert.equal((await call(asset(first.revision,'app.js'))).status,404);
assert.equal((await call(asset(build(4).release.revision,'app.js'))).status,200);
// Retain only immutable old files. The current HTML and release manifest stay authoritative.
const pinnedFetch=async (url,options)=>{
  assert.equal(options.redirect,'error');
  if(url===source+'release.json?previous='+build(9).release.revision)return Response.json(live.release);
  assert.equal(url,source+'sync/'+live.release.revision+'.bin');
  return new Response(live.packet);
};
const saved=await previousAssets(build(9).release,pinnedFetch);
assert.equal(saved.size,Object.keys(live.files).length);
assert(!saved.has('index.html') && !saved.has('release.json'));
assert(saved.get('sync/'+live.release.revision+'.bin').equals(live.packet));
for(const [name,contents] of Object.entries(live.files)) {
  if(name!=='index.html') assert.equal(saved.get(asset(live.release.revision,name)).toString(),contents);
}
assert.equal((await previousAssets(live.release,async()=>Response.json(live.release))).size,0);
live.packet[0]^=1;
await assert.rejects(previousAssets(build(9).release,pinnedFetch),/checksum/);
await assert.rejects(previousAssets(build(9).release,async()=>new Response('x'.repeat(65537))),/超出/);
console.log('通过正常同步、损坏包、服务中断、版本回退、路径限制、私有信息隔离和旧版缓存测试。');
