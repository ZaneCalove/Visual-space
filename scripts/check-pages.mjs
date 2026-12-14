import { readFileSync, readdirSync, statSync } from 'node:fs';
import { posix, relative, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

const web = process.argv.includes('--web');
const root = new URL(web ? '../web-upload/docs/' : '../docs/', import.meta.url);
const files = new Set(readdirSync(root,{recursive:true, withFileTypes:true}).filter(e=>e.isFile())
  .map(e=>relative(fileURLToPath(root),join(e.parentPath,e.name)).replaceAll('\\','/')));
const read = f => readFileSync(new URL(f,root),'utf8');
const html = read('index.html');
const map = JSON.parse(html.match(/<script type="importmap">([^<]+)<\/script>/)?.[1] || '{}').imports || {};
let refs=0;
function check(from, path) {
  if (path.startsWith('data:') || path.startsWith('#')) return;
  const name = (map[path] || path).split(/[?#]/)[0];
  const target = posix.join(posix.dirname(from),name);
  assert(!name.startsWith('/') && files.has(target), from+' 的引用不存在或不适合子目录部署 '+path);
  refs++;
}
for (const [,path] of html.matchAll(/(?:src|href)="([^"]+)"/g)) check('index.html',path);
for (const path of Object.values(map)) check('index.html',path);
for (const f of files) {
  assert(!/\.(pptx?|viewlab|json|env|zip)$/i.test(f),'请勿将课件、个人数据或配置放入发布目录 '+f);
  if (!f.endsWith('.js')) continue;
  const syntax = spawnSync(process.execPath,['--check',fileURLToPath(new URL(f,root))],{encoding:'utf8'});
  assert.equal(syntax.status,0,syntax.stderr||f);
  const code = read(f);
  for (const [,path] of code.matchAll(/(?:\bfrom\s*|\bimport\s*(?:\(\s*)?|\bnew URL\(\s*)['"]([^'"]+?)['"]/g)) {
    if (path==='three'||/\.js(?:[?#]|$)/.test(path)) check(f,path);
  }
}
for (const name of ['LICENSE-three.txt','LICENSE-csg.txt']) assert(files.has('vendor/'+name),name);
assert(files.has('app.js') && refs>5);
if(web) {
  assert(files.size+2 <= 100);
  for(const name of files) assert(statSync(new URL(name,root)).size<25*1024*1024);
}
console.log('通过子目录引用与语法检查，共 '+files.size+' 个文件，'+refs+' 处引用。');
