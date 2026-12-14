// Keep one previous asset tree for tabs that are still running the old entry.
// Only read the fixed public origin. Never execute or import downloaded content.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname,join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseManifest,checkPacket } from '../bridge/mirror.mjs';

const origin='https://zanecalove.github.io/Visual-space/';
async function download(path,limit,fetcher) {
  const response=await fetcher(origin+path,{redirect:'error',signal:AbortSignal.timeout(15000),
    headers:{'Cache-Control':'no-cache'}});
  if(response.status!==200 || !response.body)throw new Error('HTTP '+response.status);
  const chunks=[];
  let size=0;
  for await (const chunk of response.body) {
    size+=chunk.length;
    if (size>limit) throw new Error('旧版本文件超出预期长度');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function previousAssets(current,fetcher=fetch) {
  const bytes=await download('release.json?previous='+current.revision,65536,fetcher);
  const release=parseManifest(JSON.parse(bytes.toString('utf8')));
  const id=release.manifest.revision;
  if (current.revision===id || current.sequence<=release.manifest.sequence) return new Map();
  const source='sync/'+id+'.bin';
  const packet=await download(source,release.size,fetcher);
  await checkPacket(release,packet);
  const output=new Map([[source,packet]]);
  for (const [name,{offset,length}] of release.table) {
    if (name==='index.html') continue;
    output.set('r/'+id+'/'+name,packet.subarray(offset,offset+length));
  }
  return output;
}

if (process.argv[1]===fileURLToPath(import.meta.url)) {
  const target=fileURLToPath(new URL('../pages-output/',import.meta.url));
  const current=parseManifest(JSON.parse(await readFile(join(target,'release.json'),'utf8'))).manifest;
  let assets;
  try {
    assets=await previousAssets(current);
  } catch (err) {
    // Optional on first deployment, service outages, or invalid old packets.
    console.warn('::warning::上一版暂时无法保留，旧页面请保存后刷新。'+err.message.slice(0,120));
  }
  if (assets?.size) {
    for (const [path,data] of assets) {
      const dest=join(target,path);
      await mkdir(dirname(dest),{recursive:true});
      await writeFile(dest,data,{flag:'wx'});
    }
    console.log('已为仍然打开的旧页面保留上一版 '+(assets.size-1)+' 个静态资源和同步包。');
  }
}
