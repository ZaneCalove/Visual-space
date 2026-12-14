// The public site reads only one pinned Pages origin. It has no upload API.
// All visitors share only public, verified site files. No browser data is copied.
const origin = 'https://zanecalove.github.io/Visual-space/';
const repository = 'ZaneCalove/Visual-space';
const headKey = 'visual-workshop/v1/current';
const keyFor = id => 'visual-workshop/v1/releases/' + id;
const revPattern = /^[0-9a-f]{40}$/;
const MAX_BYTES = 16 * 1024 * 1024;
const MAX_MANIFEST = 64 * 1024;
const mime = {
  html:'text/html', css:'text/css', js:'text/javascript', txt:'text/plain',
  svg:'image/svg+xml', png:'image/png', webp:'image/webp', jpg:'image/jpeg', woff2:'font/woff2'
};
const encoder = new TextEncoder();
const text = bytes => new TextDecoder('utf-8',{fatal:true}).decode(bytes);
const fileType = name => mime[name.slice(name.lastIndexOf('.')+1)];
function validName(name) {
  return name.length < 180 && /^[a-zA-Z0-9][a-zA-Z0-9_.-]*(\/[a-zA-Z0-9][a-zA-Z0-9_.-]*)*$/.test(name)
    && !name.includes('..') && Object.hasOwn(mime,name.slice(name.lastIndexOf('.')+1))
    && (!name.endsWith('.html') || name === 'index.html');
}
function requireValid(condition,message) {
  if (!condition) throw new Error(message);
}
export function parseManifest(m) {
  requireValid(m?.format===1 && m.repository===repository && revPattern.test(m.revision)
    && typeof m.revision==='string' && Number.isSafeInteger(m.sequence) && m.sequence>0
    && typeof m.sha256==='string' && /^[a-f0-9]{64}$/.test(m.sha256), 'release format');
  const table = new Map();
  let size=0;
  requireValid(m.files && typeof m.files==='object' && !Array.isArray(m.files),'release file list');
  for (const [name,length] of Object.entries(m.files)) {
    requireValid(validName(name) && Number.isSafeInteger(length) && length>0 && size+length<=MAX_BYTES,'release asset');
    table.set(name,{offset:size,length});
    size+=length;
  }
  for(const name of ['index.html','app.js','workshop.css','vendor/LICENSE-three.txt','vendor/LICENSE-csg.txt']) {
    requireValid(table.has(name),'release incomplete');
  }
  return {manifest:m,table,size};
}
export async function checkPacket(release,buffer) {
  requireValid(buffer.byteLength===release.size,'release length');
  const hash=await crypto.subtle.digest('SHA-256',buffer);
  const digest=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
  requireValid(digest===release.manifest.sha256,'release checksum');
  const {offset,length}=release.table.get('index.html');
  const html=text(buffer.slice(offset,offset+length));
  const id=release.manifest.revision;
  requireValid(html.includes('name="visual-workshop-build" content="'+id+'"')
    && html.includes('./r/'+id+'/app.js') && html.includes('./r/'+id+'/workshop.css'),'release entry');
}
async function download(fetcher,file,limit,ms) {
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(),ms);
  try {
    const r=await fetcher(origin+file,{
      redirect:'error',signal:controller.signal,headers:{'Accept':'*/*','Cache-Control':'no-cache'}
    });
    requireValid(r.status===200 && r.body && Number(r.headers.get('content-length')||0)<=limit,'release not available');
    const reader=r.body.getReader();
    const parts=[];
    let length=0;
    while(true) {
      const chunk=await reader.read();
      if(chunk.done) break;
      length+=chunk.value.byteLength;
      if(length>limit) {await reader.cancel();throw new Error('release response too large');}
      parts.push(chunk.value);
    }
    const bytes=new Uint8Array(length);
    let pos=0;
    for(const part of parts){bytes.set(part,pos);pos+=part.byteLength;}
    return bytes;
  } finally {clearTimeout(timer);}
}
const send=(req,status,body,type,revision,immutable=false,source='release')=>{
  const headers = new Headers({
    'content-type':type+(/^(text\/|image\/svg|application\/json)/.test(type)?'; charset=utf-8':''),
    'cache-control':immutable?'public, max-age=31536000, immutable':'no-store',
    'x-content-type-options':'nosniff',
    'referrer-policy':'strict-origin-when-cross-origin',
    'x-workshop-version':revision,
    'x-workshop-source':source
  });
  return new Response(req.method==='HEAD'?null:body,{status,headers});
};

// R2 stores a single, byte-addressable packet per revision. A conditional pointer
// change is the only moment a new release becomes active.
export function createMirror(builtin,{fetcher=fetch,now=Date.now}={}) {
  let current=null, lastCheck=-Infinity;
  const recent=new Map();
  function remember(release) {
    const id=release.manifest.revision;
    recent.set(id,release);
    if (recent.size>5) recent.delete(recent.keys().next().value);
    return release;
  }
  async function readHead(bucket) {
    const item=await bucket.get(headKey);
    if (!item) return null;
    const stored=await item.json();
    const release=remember(parseManifest(stored.release));
    return {release,etag:item.etag,previous:stored.previous || []};
  }
  function select(state) {
    if (state && (!current || state.release.manifest.sequence>=current.release.manifest.sequence)) {
      current=state;
    }
    return current;
  }
  async function update(bucket) {
    const previous=select(await readHead(bucket));
    const raw=await download(fetcher,'release.json?period='+Math.floor(now()/15000),MAX_MANIFEST,6000);
    const release=parseManifest(JSON.parse(text(raw)));
    const m=release.manifest;
    if (previous && previous.release.manifest.sequence>=m.sequence) return;
    const data=await download(fetcher,'sync/'+m.revision+'.bin',release.size,20000);
    await checkPacket(release,data);
    const key=keyFor(m.revision);
    await bucket.put(key+'.bin',data);
    await bucket.put(key+'.json',JSON.stringify(m));
    const generations=previous ? [previous.release.manifest.revision,...previous.previous] : [];
    const keep=[...new Set(generations)].filter(id=>id!==m.revision && revPattern.test(id));
    const history=keep.slice(0,4);
    const condition=previous ? {etagMatches:previous.etag} : {etagDoesNotMatch:'*'};
    const result=await bucket.put(headKey,JSON.stringify({release:m,previous:history}),{onlyIf:condition});
    if(!result) {select(await readHead(bucket));return;}
    select({release:remember(release),previous:history,etag:result.etag});
    // Only retire this mirror's cache entries. Never touch any user-owned objects.
    for(const old of keep.slice(4)){
      const base=keyFor(old);
      await bucket.delete([base+'.bin',base+'.json']);
    }
  }
  async function active(bucket,ctx,blocking) {
    if(!current && bucket) select(await readHead(bucket));
    const age=now()-lastCheck;
    if (bucket && age>=(blocking?12000:60000)) {
      lastCheck=now();
      const task=update(bucket).catch(err=>console.warn('Site refresh skipped',err.message));
      if (blocking || !ctx?.waitUntil) await task;
      else ctx.waitUntil(task);
    }
    return current?.release;
  }
  async function pinned(bucket,id) {
    if (recent.has(id)) return recent.get(id);
    const raw=await bucket.get(keyFor(id)+'.json');
    if(!raw) return null;
    const parsed=parseManifest(await raw.json());
    return parsed.manifest.revision===id ? remember(parsed) : null;
  }
  return {
    async fetch(req,env,ctx) {
      const path=new URL(req.url).pathname;
      const fail=code=>send(req,code,code===404?'Not found':'Unavailable','text/plain','none');
      if(req.method!=='GET' && req.method!=='HEAD')return fail(405);
      const entry=path==='/'||path==='/index.html';
      const info=path==='/release.json';
      const versioned=path.match(/^\/r\/([0-9a-f]{40}|builtin)\/(.+)$/);
      const name=entry?'index.html':versioned?.[2]||path.slice(1);
      if (!info && !validName(name)) return fail(404);
      const fallback=()=>{
        if (info) return send(req,200,JSON.stringify({format:1,repository,revision:'builtin',sequence:0}),'application/json','builtin',false,'backup');
        if (!Object.hasOwn(builtin,name)) return fail(404);
        return send(req,200,builtin[name],fileType(name),'builtin',false,'backup');
      };
      if(versioned?.[1]==='builtin') return fallback();
      const bucket=env.RELEASES;
      try {
        const release=versioned ? await pinned(bucket,versioned[1]) : await active(bucket,ctx,info);
        if(!release) return versioned?fail(404):fallback();
        const m=release.manifest;
        if(info) return send(req,200,JSON.stringify(m),'application/json',m.revision);
        const range=release.table.get(name);
        if(!range) return versioned?fail(404):fallback();
        const file = req.method==='HEAD' ? null : await bucket.get(keyFor(m.revision)+'.bin',{range});
        if(req.method!=='HEAD' && !file?.body) throw new Error('release asset missing');
        return send(req,200,file?.body||null,fileType(name),m.revision,!!versioned);
      } catch(err) {
        console.warn('Site read unavailable',err.message);
        return versioned ? fail(503) : fallback();
      }
    }
  };
}
