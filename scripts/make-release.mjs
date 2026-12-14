import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseManifest, checkPacket } from '../bridge/mirror.mjs';

export async function publishTree({source,target,revision,sequence}) {
  if (!/^[0-9a-f]{40}$/.test(revision) || !Number.isSafeInteger(sequence) || sequence<=0)
    throw new Error('需要有效的提交编号和发布顺序');
  await mkdir(target,{recursive:true});
  if ((await readdir(target)).length) throw new Error('发布目录已有内容。请移出旧构建后重试。');
  const root=join(target,'r',revision);
  const entries=await readdir(source,{recursive:true,withFileTypes:true});
  if (entries.some(e=>!e.isFile() && !e.isDirectory())) throw new Error('不接受软链接或设备文件');
  const names=entries.filter(e=>e.isFile())
    .map(e=>relative(source,join(e.parentPath,e.name)).replaceAll('\\','/')).sort();
  const data=await Promise.all(names.map(async name=>{
    const bytes=await readFile(join(source,name));
    if (name!=='index.html') return bytes;
    // Preserve hash routing. A <base> tag would change the behavior of #lab links.
    const html=bytes.toString('utf8')
      .replace('</title>','</title><meta name="visual-workshop-build" content="'+revision+'">')
      .replace(/(src|href)="(?:\.\/)?(app\.js|workshop\.css)(?:\?[^"]*)?"/g,
        (_,attr,path)=>attr+'="./r/'+revision+'/'+path+'"');
    return Buffer.from(html);
  }));
  const packet=Buffer.concat(data);
  const manifest={
    format:1,repository:'ZaneCalove/Visual-space',revision,sequence,
    sha256:createHash('sha256').update(packet).digest('hex'),
    files:Object.fromEntries(names.map((name,i)=>[name,data[i].length]))
  };
  await checkPacket(parseManifest(manifest),packet);
  await Promise.all([mkdir(join(root,'vendor'),{recursive:true}),mkdir(join(target,'sync'),{recursive:true})]);
  await Promise.all(names.map((name,i)=>writeFile(name==='index.html'?join(target,name):join(root,name),data[i])));
  await Promise.all([
    writeFile(join(target,'release.json'),JSON.stringify(manifest)),
    writeFile(join(target,'sync',revision+'.bin'),packet)
  ]);
  return manifest;
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const base=fileURLToPath(new URL('../',import.meta.url));
  const manifest=await publishTree({
    source:join(base,'web-upload','docs'),target:join(base,'pages-output'),
    revision:process.env.GITHUB_SHA,sequence:Number(process.env.GITHUB_RUN_ID)
  });
  console.log('已生成 '+manifest.revision.slice(0,8)+'，共 '+Object.keys(manifest.files).length+' 个公开文件。');
}
