// Copy the site to an output folder, naming the service worker cache after a hash of the files.
//   node tools/build.js <empty output folder>
// The file list comes from ASSETS in sw.js. Nothing is written unless every check passes.
const fs = require('fs'), path = require('path'), vm = require('vm');
const { createHash } = require('crypto');

const root = path.join(__dirname, '..');
const sha256 = data => createHash('sha256').update(data).digest('hex');
const fail = msg => { console.error('build: ' + msg); process.exit(1); };
const read = file => {
  try { return fs.readFileSync(path.join(root, file)); }
  catch (err) { return fail(`cannot read ${file} (${err.code})`); }
};

const out = process.argv[2] ? path.resolve(process.argv[2]) : fail('usage: node tools/build.js <empty output folder>');
if (fs.existsSync(out) && fs.readdirSync(out).length) fail(`${out} is not empty`);

const sw = read('sw.js').toString();
const placeholder = /^const CACHE = 'sandsort-dev';/gm;
if ((sw.match(placeholder) || []).length !== 1) fail("sw.js must contain the line const CACHE = 'sandsort-dev'; exactly once");
const list = sw.match(/^const ASSETS = (\[[\s\S]*?\]);/m) || fail('no ASSETS list in sw.js');
const assets = vm.runInNewContext(list[1]);
// cache.addAll() rejects duplicates, which would stop the service worker installing.
if (!assets.length || new Set(assets).size !== assets.length) fail('ASSETS is empty or lists a file twice');

const files = new Map(); // path -> contents
for (const asset of assets) {
  const file = path.posix.normalize(asset.endsWith('/') ? asset + 'index.html' : asset);
  if (file.startsWith('/') || file.startsWith('..')) fail(`${asset} in ASSETS is outside the site`);
  files.set(file, read(file));
}

// Files used by a page or script must be in ASSETS, or they would not be deployed or work offline.
for (const [file, data] of files) {
  if (!/\.(html|js|mjs)$/.test(file)) continue;
  const text = data.toString().replace(/<!--[\s\S]*?-->/g, '');
  const refs = [...text.matchAll(/(['"`])([\w./-]+\.(?:m?js|css))(?:[?#][^'"`]*)?\1/g)].map(m => m[2]);
  if (file.endsWith('.html'))
    for (const m of text.matchAll(/<(?:script|link|img)\b[^>]*?\s(?:src|href)\s*=\s*["']?([^"'\s>?#]+)/gi))
      if (!/^([a-z][a-z\d+.-]*:|\/\/)/i.test(m[1])) refs.push(m[1]);
  for (const ref of refs) {
    // Imports are relative to the script, workers to the page.
    const found = [ref, path.posix.join(path.posix.dirname(file), ref)].map(p => path.posix.normalize(p));
    if (!found.some(p => p === 'sw.js' || files.has(p))) fail(`${file} uses ${ref}, which is not in ASSETS in sw.js`);
  }
}

const lines = [...files, ['sw.js', sw]].map(([file, data]) => `${sha256(data)}  ${file}\n`);
const cache = 'sandsort-' + sha256(lines.join('')).slice(0, 12);

files.set('CNAME', read('CNAME'));
files.set('sw.js', sw.replace(placeholder, `const CACHE = '${cache}';`));
for (const [file, data] of files) {
  fs.mkdirSync(path.dirname(path.join(out, file)), { recursive: true });
  fs.writeFileSync(path.join(out, file), data);
}
console.log(cache);
