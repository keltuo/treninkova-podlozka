// Ikony webové aplikace (PWA) do assets/icons/ z ikony aplikace assets/img/art/app_icon.webp. Potřebuje ffmpeg.
// Maskovatelná ikona má motiv zmenšený na 80 %, aby ho systém mohl oříznout do kruhu nebo zaobleného čtverce.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';

const SRC = 'assets/img/art/app_icon.webp';
const OUT = 'assets/icons';
const BG = '0x0A0A0C'; // stejné pozadí jako ikona Android aplikace
const ff = (args) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { encoding: 'utf8' }); if (r.error || r.status !== 0) throw new Error(`ffmpeg: ${r.error ? r.error.message : r.stderr}`); }; // r.error = ffmpeg není nainstalovaný
/** Ikona size×size: motiv zabere podíl `inner` plochy, zbytek je pozadí. */
const icon = (name, size, inner = 1) => {
  const s = Math.round(size * inner);
  ff(['-f', 'lavfi', '-i', `color=${BG}:s=${size}x${size}`, '-i', SRC, '-filter_complex', `[1:v]scale=${s}:${s}:flags=lanczos[i];[0:v][i]overlay=(W-w)/2:(H-h)/2:format=auto,format=rgb24`, '-frames:v', '1', `${OUT}/${name}`]);
  console.log(name, `${size}×${size}`, Math.round(fs.statSync(`${OUT}/${name}`).size / 1024) + ' kB');
};

fs.mkdirSync(OUT, { recursive: true });
icon('icon-192.png', 192);
icon('icon-512.png', 512);
icon('icon-maskable-512.png', 512, 0.8);
icon('apple-touch-icon.png', 180);
