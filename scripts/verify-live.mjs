import { createHash } from 'node:crypto';
import { parseManifest, checkPacket } from '../bridge/mirror.mjs';
import { fileURLToPath } from 'node:url';

const pages='https://zanecalove.github.io/Visual-space/';
const sites='https://visual-workshop.supermaple9.chatgpt.site/';

async function get(url) {
  const response=await fetch(url,{headers:{'cache-control':'no-cache'},redirect:'error',
    signal:AbortSignal.timeout(25000)});
  if(!response.ok) throw new Error(url+' 返回 '+response.status);
  return response;
}
async function manifest(base) {
  const info=await get(base+'release.json?check='+Date.now());
  return parseManifest(await info.json());
}
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
export function sameSiteFile(expected,actual,{original=false,name}={}) {
  if(hash(expected)===hash(actual))return true;
  if(!original || name!=='index.html')return false;
  // The hosting edge may append its own Cloudflare browser script immediately
  // before </body>. Compare the entire app on both sides of this single slot.
  const cut=expected.lastIndexOf('</body>');
  if(cut<0 || actual.length<=expected.length || actual.length-expected.length>8192)return false;
  const end=cut+actual.length-expected.length;
  if(!actual.subarray(0,cut).equals(expected.subarray(0,cut))
    || !actual.subarray(end).equals(expected.subarray(cut)))return false;
  const extra=actual.subarray(cut,end).toString('utf8');
  return extra.startsWith('<script>(function(){') && extra.endsWith('})();</script>')
    && extra.includes('/cdn-cgi/challenge-platform/') && extra.includes('__CF')
    && !/<\/?script\b/i.test(extra.slice(8,-9));
}
export async function compare(expected,{all=false}={}) {
  const [left,right]=await Promise.all([manifest(pages),manifest(sites)]);
  if (left.manifest.revision!==right.manifest.revision || left.manifest.sha256!==right.manifest.sha256
    || JSON.stringify(left.manifest.files)!==JSON.stringify(right.manifest.files))
    throw new Error('发布尚未同步。Pages '+left.manifest.revision.slice(0,8)+'，原站 '+right.manifest.revision.slice(0,8));
  const id=left.manifest.revision;
  if (expected && id!==expected) throw new Error('当前版本 '+id.slice(0,8)+'，目标版本 '+expected.slice(0,8));
  const bundle=Buffer.from(await (await get(pages+'sync/'+id+'.bin')).arrayBuffer());
  await checkPacket(left,bundle);
  const files=all?Array.from(left.table.keys()):['index.html','app.js','workshop.css','completion-worker.js','builder-worker.js'];
  // Limit parallel traffic for large releases. Match real served bytes, not just labels.
  for(let offset=0;offset<files.length;offset+=3){
    await Promise.all(files.slice(offset,offset+3).map(async name=>{
      const relative=name==='index.html'?'?verify='+Date.now():'r/'+id+'/'+name;
      const item=left.table.get(name);
      if(!item) throw new Error('缺少 '+name);
      const expectedFile=bundle.subarray(item.offset,item.offset+item.length);
      await Promise.all([pages,sites].map(async base=>{
        const file=await get(base+relative);
        if(!sameSiteFile(expectedFile,Buffer.from(await file.arrayBuffer()),{original:base===sites,name}))
          throw new Error(base+name+' 校验不一致');
      }));
    }));
  }
  console.log('两站版本一致 '+id+'，已校验 '+files.length+' 个文件的实际内容。');
}

if (process.argv[1]===fileURLToPath(import.meta.url)) {
  const attempts=process.argv.includes('--wait')?18:1;
  for (let i=0;i<attempts;i++){
    try {await compare(process.env.GITHUB_SHA,{all:process.argv.includes('--all')}); break;}
    catch(error) {
      console.warn(error.message,error.cause?.code||'');
      if(i===attempts-1) throw error;
      await new Promise(resolve=>setTimeout(resolve,10000));
    }
  }
}
