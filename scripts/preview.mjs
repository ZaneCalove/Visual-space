// 只提供所选版本的公开文件，模拟 GitHub Pages 的仓库子目录。
import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { extname } from 'node:path';
const compact = process.argv.includes('--web');
const root = new URL(compact ? '../web-upload/docs/' : '../docs/', import.meta.url);
const port = Number(process.env.PORT || (compact ? 4174 : 4173));
const base = '/visual-workshop/';
const mime = {'.js':'text/javascript', '.html':'text/html', '.css':'text/css',
  '.txt':'text/plain', '.svg':'image/svg+xml', '.png':'image/png'};
const routes = new Map();
async function index(dir, prefix) {
  for (const entry of await readdir(dir, {withFileTypes:true})) {
    if (entry.name.startsWith('.')) continue;
    const name = encodeURIComponent(entry.name);
    if (entry.isDirectory()) await index(new URL(name+'/',dir),prefix+name+'/');
    if (entry.isFile() && mime[extname(name)]) routes.set(prefix+name, new URL(name,dir));
  }
}
await index(root,base);
if (!routes.has(base+'index.html')) throw new Error('找不到入口文件');
createServer(async (req,res) => {
  try {
    const path = new URL(req.url, 'http://127.0.0.1').pathname;
    if (path === '/' || path === base.slice(0,-1)) return res.writeHead(302,{Location:base}).end();
    const key = path === base ? base+'index.html' : path;
    // Discover newly created public modules on the first reload, still using
    // the allowlisted directory walk instead of resolving request paths.
    if (!routes.has(key) && key.startsWith(base) && mime[extname(key)]) await index(root,base);
    if (!routes.has(key)) return res.writeHead(404).end();
    const data = await readFile(routes.get(key));
    res.writeHead(200,{'Content-Type':mime[extname(key)]+'; charset=utf-8',
      'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch { res.writeHead(400).end(); }
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+base));
