// Run in the private Sites checkout, with a known-good static version in fallback/.
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { join,relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import assert from 'node:assert/strict';

const root=fileURLToPath(new URL('../',import.meta.url));
const fallback=join(root,'fallback');
const [src,hosting,entries]=await Promise.all([
  readFile(join(root,'bridge','mirror.mjs'),'utf8'),
  readFile(join(root,'.openai','hosting.json'),'utf8'),
  readdir(fallback,{recursive:true,withFileTypes:true})
]);
const config=JSON.parse(hosting);
assert(config.project_id && !config.static && config.r2==='RELEASES');
const pairs=await Promise.all(entries.filter(e=>e.isFile()).map(async e=>{
  const path=join(e.parentPath,e.name);
  const name=relative(fallback,path).replaceAll('\\','/');
  assert(/^[a-zA-Z0-9_/.-]+\.(?:html|txt|css|js)$/.test(name),name);
  let body=await readFile(path,'utf8');
  if (name==='index.html'){
    body=body.replace(/(src|href)="(?:\.\/)?([a-zA-Z0-9_.-]+\.(?:css|js))(\?[^"]*)?"/g,
        (_,key,file,version)=>key+'="./r/builtin/'+file+(version||'')+'"')
      .replace('"three":"./vendor/three.module.js"','"three":"./r/builtin/vendor/three.module.js"');
    assert(body.includes('./r/builtin/app.js'));
  }
  return [name,body];
}));
const backup=Object.fromEntries(pairs.sort(([a],[b])=>a.localeCompare(b,'en')));
assert(backup['index.html'] && backup['app.js'] && backup['completion-sheet.js']);
const worker=src+'\nexport default createMirror('+JSON.stringify(backup)+');\n';
assert(gzipSync(worker).length<3*1024*1024);
const output=join(root,'dist','server','index.js');
await Promise.all([mkdir(join(root,'dist','server'),{recursive:true}),mkdir(join(root,'dist','.openai'),{recursive:true})]);
await Promise.all([writeFile(output,worker),writeFile(join(root,'dist','.openai','hosting.json'),hosting)]);
const {default:app}=await import(pathToFileURL(output));
const entry=await app.fetch(new Request('https://test.example/'),{});
assert.equal(entry.status,200);
assert.equal(await entry.text(),backup['index.html']);
console.log('Verified ESM bridge and '+pairs.length+' bundled fallback files.');
