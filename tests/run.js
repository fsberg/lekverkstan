// Kör alla tester: node tests/run.js  (första gången: cd tests && npm install)
const { spawnSync } = require('child_process');
const fs = require('fs'), path = require('path');
const files = fs.readdirSync(__dirname).filter(f => f.endsWith('.test.js')).sort();
let bad = 0;
for (const f of files) {
  const r = spawnSync(process.execPath, [path.join(__dirname, f)], { encoding: 'utf8' });
  const out = (r.stdout || '') + (r.stderr || '');
  const ok = r.status === 0;
  if (!ok) bad++;
  console.log(`${ok ? '✅' : '❌'} ${f}`);
  if (!ok || process.argv.includes('-v')) console.log(out.split('\n').filter(l => !ok || l.trim()).map(l => '   ' + l).join('\n'));
}
console.log(bad ? `\n${bad} av ${files.length} testfiler misslyckades` : `\nAlla ${files.length} testfiler gick igenom`);
process.exit(bad ? 1 : 0);
