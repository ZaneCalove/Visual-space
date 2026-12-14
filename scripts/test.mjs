import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const cases = readdirSync(new URL('../tests/', import.meta.url))
  .filter(name => name.endsWith('.mjs') && !name.endsWith('loader.mjs')).sort();
if (!cases.length) throw new Error('找不到测试文件');
const failed = [];
for (const file of cases) {
  const run = spawnSync(process.execPath, ['--import', './tests/register-loader.mjs', 'tests/' + file], {
    cwd: root, encoding: 'utf8', timeout: 120000
  });
  if (run.status === 0) console.log('✓ ' + file);
  else {
    failed.push(file);
    console.error('× ' + file, run.error ?? '', run.stdout, run.stderr);
  }
}
console.log('通过 ' + (cases.length - failed.length) + ' / ' + cases.length + ' 组测试');
if (failed.length) process.exitCode = 1;
