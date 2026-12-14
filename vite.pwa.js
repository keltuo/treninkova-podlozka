// Vite plugin: po buildu zapíše sw.js (service worker pro PWA) se seznamem všech souborů buildu a jejich revizí.
// Šablona je src/pwa/sw.js. Používá ho build pro Android i webová varianta; service worker se registruje jen na webu (src/core/pwa.js).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const TEMPLATE = 'src/pwa/sw.js';
const SKIP = /(^|\/)(sw\.js|\.DS_Store|[^/]+\.md)$/; // sám sebe a dokumentaci, která se do buildu kopíruje s obrázky a zvuky

/** Stáhnout hned při instalaci: kód, styly, písma (woff2), grafika rozhraní, efekty, hudba, ikony, pokyny ukázek. Ostatní až při použití. */
export const isCore = (p) => p === 'index.html' || p === 'app.webmanifest' || p === 'manifest.json'
  || (p.startsWith('assets/') && !p.endsWith('.woff'))
  || /^audio\/voice\/trener\/(fw_|task_)/.test(p)
  || p.startsWith('img/art/') || p.startsWith('icons/') || p.startsWith('audio/sfx/') || p.startsWith('audio/music/');

const walk = (dir, base = dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const full = path.join(dir, e.name);
  return e.isDirectory() ? walk(full, base) : [path.relative(base, full).split(path.sep).join('/')];
});

/** Seznam souborů buildu: cesta -> revize (začátek otisku obsahu). */
export function listFiles(outDir) {
  const files = {};
  for (const p of walk(outDir).filter((x) => !SKIP.test(x)).sort()) {
    files[p] = crypto.createHash('sha1').update(fs.readFileSync(path.join(outDir, p))).digest('hex').slice(0, 10);
  }
  return files;
}

/** Doplní do šablony service workeru seznam souborů. */
export function renderSw(template, files, version = '') {
  const core = Object.keys(files).filter(isCore);
  const out = template.replace('/*__FILES__*/{}', JSON.stringify(files)).replace('/*__CORE__*/[]', JSON.stringify(core))
    .replace("/*__VERSION__*/''", JSON.stringify(String(version)));
  if (out === template || !out.includes(JSON.stringify(core))) throw new Error('vite.pwa.js: šablona service workeru nemá očekávané značky');
  return out;
}

export default function pwa() {
  let outDir;
  return {
    name: 'podlozka-pwa',
    apply: 'build',
    configResolved(c) { outDir = path.resolve(c.root, c.build.outDir); },
    closeBundle() {
      if (!fs.existsSync(path.join(outDir, 'index.html'))) return; // build selhal dřív
      const files = listFiles(outDir);
      fs.writeFileSync(path.join(outDir, 'sw.js'), renderSw(fs.readFileSync(TEMPLATE, 'utf8'), files, JSON.parse(fs.readFileSync('package.json', 'utf8')).version));
      const core = Object.keys(files).filter(isCore);
      const mb = (list) => (list.reduce((a, p) => a + fs.statSync(path.join(outDir, p)).size, 0) / 1048576).toFixed(1);
      console.log(`PWA: sw.js, ${Object.keys(files).length} souborů (${mb(Object.keys(files))} MB), při instalaci ${core.length} (${mb(core)} MB)`);
    },
  };
}
