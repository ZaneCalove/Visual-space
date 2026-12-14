// 生成独立静态版。官方双站发布接着由 make-release.mjs 加入版本标识和同步包。
import {build} from 'esbuild';
import {readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';

const base = fileURLToPath(new URL('../',import.meta.url));
const docs = join(base,'docs');
const output = join(base,'web-upload');
const dest = join(output,'docs');
const read = name => readFileSync(join(docs,name),'utf8');
if (existsSync(output) && readdirSync(output).length)
  throw new Error('web-upload 目录已有内容。请先将旧版移到别处，再重新打包。');

const workers = readdirSync(docs).filter(name=>name.endsWith('-worker.js'));
const scripts = await build({
  absWorkingDir:docs, entryPoints:['app.js',...workers], outdir:dest,
  format:'esm', bundle:true, splitting:true, platform:'browser',
  charset:'utf8', target:'es2022', legalComments:'inline', write:false,
  chunkNames:'part-[hash]', entryNames:'[name]',
  plugins:[{
    name:'resolve-local-modules',
    setup(api) {
      api.onResolve({filter:/^three$/},()=>({path:join(docs,'vendor','three.module.js')}));
      // 统一有无版本参数的本地依赖，避免多次创建同一模块和共享状态。
      api.onResolve({filter:/^\.{1,2}\/.*\.js\?v=/},args=>({
        path:resolve(args.resolveDir,args.path.split('?')[0])
      }));
    }
  }]
});

// 按原有顺序和媒体条件合并样式，保持屏幕显示与打印的差异。
const styles = [];
let html = read('index.html').replace(/<link rel="stylesheet" href="([^"?]+)(?:\?[^"]*)?"(?: media="([^"]+)")?>/g,
  (_,name,media)=>{
    const body = read(name);
    if (/@import\s|url\(\s*['"]?\.\.\//i.test(body)) throw new Error('请检查样式引用 '+name);
    styles.push('/* '+name+' */\n'+(media?'@media '+media+' {\n'+body+'\n}':body));
    return styles.length===1 ? '<link rel="stylesheet" href="./workshop.css">' : '';
  });
html = html.replace(/<script type="importmap">[^<]+<\/script>/,'');
if (!styles.length || scripts.outputFiles.length < workers.length+1) throw new Error('输出不完整');

mkdirSync(join(dest,'vendor'),{recursive:true});
for (const file of scripts.outputFiles) writeFileSync(file.path,file.contents);
writeFileSync(join(dest,'index.html'),html);
writeFileSync(join(dest,'workshop.css'),styles.join('\n'));
for(const file of ['LICENSE-csg.txt','LICENSE-three.txt'])
  copyFileSync(join(docs,'vendor',file),join(dest,'vendor',file));
copyFileSync(join(base,'preview.svg'),join(output,'preview.svg'));
copyFileSync(join(base,'scripts','web-readme.md'),join(output,'README.md'));
execFileSync(process.execPath,['scripts/check-pages.mjs','--web'],{cwd:base,stdio:'inherit'});
console.log('上传 web-upload 内的 docs 文件夹、README.md 和 preview.svg。');
