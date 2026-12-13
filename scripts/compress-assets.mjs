// Převede hlasy, fotky karet a loga klubů do úsporných formátů a původní soubory smaže. Potřebuje ffmpeg.
//   assets/audio/voice/<styl>/*.wav  ->  .mp3  (48 kb/s, mono, 24 kHz)
//   assets/img/cards/*.jpg|png       ->  .webp (šířka nejvýš 600 px)   + přepíše "photo" v src/content/cards.json
//   assets/img/teams/*.png           ->  .webp (nejvýš 384 px)         + přepíše "logo" v src/config/teams.json
// Spouští se po skriptech, které tyto soubory vyrábějí (trim-voices, fetch-cards). Jde pouštět opakovaně:
// převádí jen to, co ještě převedené není. Hudba a efekty zůstávají ve WAV (smyčka v MP3 by měla slyšitelný šev).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ff = (args) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { encoding: 'utf8' }); if (r.error || r.status !== 0) throw new Error(`ffmpeg: ${r.error ? r.error.message : r.stderr}`); };
const size = (f) => fs.statSync(f).size;
const mb = (n) => (n / 1048576).toFixed(1) + ' MB';

/** Převede soubory s danými příponami ve složce; vrací { count, before, after }. */
function convert(dir, exts, toExt, args) {
  const stat = { count: 0, before: 0, after: 0 };
  if (!fs.existsSync(dir)) return stat;
  for (const name of fs.readdirSync(dir).sort()) {
    const ext = path.extname(name).toLowerCase();
    if (!exts.includes(ext)) continue;
    const src = path.join(dir, name);
    const dst = path.join(dir, path.basename(name, path.extname(name)) + toExt);
    ff(['-i', src, ...args, dst]);
    if (!fs.existsSync(dst) || size(dst) === 0) throw new Error(`Převod selhal: ${src}`);
    stat.count++; stat.before += size(src); stat.after += size(dst);
    fs.rmSync(src); // až po úspěšném převodu
  }
  return stat;
}
const report = (label, s) => console.log(s.count ? `${label}: ${s.count} souborů, ${mb(s.before)} -> ${mb(s.after)}` : `${label}: nic k převodu`);

// ---- hlasy ----
const VOICE = 'assets/audio/voice';
for (const style of fs.existsSync(VOICE) ? fs.readdirSync(VOICE).filter((d) => fs.statSync(path.join(VOICE, d)).isDirectory()) : []) {
  report(`hlasy ${style}`, convert(path.join(VOICE, style), ['.wav'], '.mp3', ['-c:a', 'libmp3lame', '-b:a', '48k', '-ar', '24000', '-ac', '1']));
}

// ---- fotky karet ----
report('fotky karet', convert('assets/img/cards', ['.jpg', '.jpeg', '.png'], '.webp', ['-vf', "scale='min(600,iw)':-2:flags=lanczos", '-c:v', 'libwebp', '-quality', '78', '-compression_level', '6']));
// ---- loga klubů (průhlednost zůstává) ----
report('loga klubů', convert('assets/img/teams', ['.png', '.jpg', '.jpeg'], '.webp', ['-vf', "scale='min(384,iw)':'min(384,ih)':force_original_aspect_ratio=decrease:flags=lanczos", '-c:v', 'libwebp', '-quality', '88', '-compression_level', '6']));

// ---- odkazy v datech: přípona se přepíše jen tam, kde převedený soubor opravdu existuje ----
function relink(jsonFile, field, baseDir, indent) {
  const raw = fs.readFileSync(jsonFile, 'utf8');
  const data = JSON.parse(raw);
  let changed = 0;
  for (const item of data) {
    const v = item[field];
    if (!v || v.endsWith('.webp')) continue;
    const next = v.replace(/\.(jpe?g|png)$/i, '.webp');
    if (next !== v && fs.existsSync(path.join(baseDir, next))) { item[field] = next; changed++; }
  }
  if (changed) {
    // formát souboru zůstává: odsazení, konec souboru i konce řádků (soubory vznikly na Windows)
    let out = JSON.stringify(data, null, indent) + (/\n$/.test(raw) ? '\n' : '');
    if (raw.includes('\r\n')) out = out.replace(/\n/g, '\r\n');
    fs.writeFileSync(jsonFile, out);
  }
  console.log(`${jsonFile}: přepsáno ${changed} odkazů`);
}
const indentOf = (f) => { const m = /^\[\r?\n( +)/.exec(fs.readFileSync(f, 'utf8')); return m ? m[1].length : 0; }; // odsazení první položky pole
relink('src/content/cards.json', 'photo', 'assets/img/cards', indentOf('src/content/cards.json'));
relink('src/config/teams.json', 'logo', 'assets', indentOf('src/config/teams.json'));
