// Syntetizuje klidnou hudební smyčku na pozadí tréninku do assets/audio/music/bg_main.wav (bez externích souborů a autorských práv).
// Smyčka navazuje bez švu: všechno se do bufferu míchá „dokola“ (index modulo délka), takže dozvuk konce přechází do začátku.
import fs from 'node:fs';

const SR = 22050;             // hudba je jen z nízkých sinusů, nižší vzorkovací frekvence stačí a soubor je poloviční
const OUT = 'assets/audio/music';
const BEAT = 0.75;            // 80 úderů za minutu
const BEATS = 8;              // úderů na akord
const N = (n) => 440 * Math.pow(2, (n - 69) / 12); // MIDI nota → Hz

// C – Am – F – G: podklad (pad), bas a tóny pro arpeggio
const CHORDS = [
  { pad: [48, 55, 64], bass: 36, arp: [72, 76, 79, 76, 84, 79, 76, 79] },
  { pad: [45, 52, 60], bass: 33, arp: [69, 72, 76, 72, 81, 76, 72, 76] },
  { pad: [41, 48, 57], bass: 29, arp: [65, 69, 72, 69, 77, 72, 69, 72] },
  { pad: [43, 50, 59], bass: 31, arp: [67, 71, 74, 71, 79, 74, 71, 74] },
];
const CHORD_SEC = BEAT * BEATS;
const LEN = Math.round(CHORDS.length * CHORD_SEC * SR);
const buf = new Float32Array(LEN);
/** Přimíchá zvuk od času t0 po dobu dur; co přesáhne konec, pokračuje od začátku smyčky. */
const mix = (t0, dur, fn) => { const s0 = Math.round(t0 * SR); const n = Math.round(dur * SR); for (let i = 0; i < n; i++) buf[(s0 + i) % LEN] += fn(i / SR); };

CHORDS.forEach((c, ci) => {
  const t0 = ci * CHORD_SEC;
  // pad: měkký náběh i doznění, akordy se přes sebe prolínají; dvě lehce rozladěné sinusovky dají teplejší zvuk
  const over = 1.6; const dur = CHORD_SEC + over;
  const env = (t) => (t < over ? 0.5 - 0.5 * Math.cos(Math.PI * t / over) : t > dur - over ? 0.5 - 0.5 * Math.cos(Math.PI * (dur - t) / over) : 1);
  c.pad.forEach((n, k) => {
    const f = N(n);
    mix(t0, dur, (t) => (Math.sin(2 * Math.PI * f * t) + Math.sin(2 * Math.PI * f * 1.003 * t + k)) * 0.5 * env(t) * 0.16);
  });
  // bas: dlouhý tichý tón na první a pátou dobu
  [0, 4].forEach((b) => mix(t0 + b * BEAT, 2.6, (t) => Math.sin(2 * Math.PI * N(c.bass + 12) * t) * Math.min(1, t / 0.03) * Math.exp(-t * 1.5) * 0.2));
  // arpeggio: jemné zvonivé tóny na každou dobu
  c.arp.forEach((n, b) => {
    const f = N(n);
    mix(t0 + b * BEAT, 1.8, (t) => (Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(4 * Math.PI * f * t)) * Math.min(1, t / 0.008) * Math.exp(-t * 2.6) * (b % 4 === 0 ? 0.13 : 0.09));
  });
});

let peak = 0; for (const v of buf) peak = Math.max(peak, Math.abs(v));
const g = 0.5 / peak; // hudba je podklad pod hlas Trenéra, proto nízká špička
const out = Buffer.alloc(44 + LEN * 2);
out.write('RIFF', 0); out.writeUInt32LE(36 + LEN * 2, 4); out.write('WAVEfmt ', 8); out.writeUInt32LE(16, 16);
out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22); out.writeUInt32LE(SR, 24); out.writeUInt32LE(SR * 2, 28);
out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34); out.write('data', 36); out.writeUInt32LE(LEN * 2, 40);
for (let i = 0; i < LEN; i++) out.writeInt16LE(Math.round(buf[i] * g * 32767), 44 + i * 2);
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(`${OUT}/bg_main.wav`, out);
console.log('bg_main', (LEN / SR).toFixed(2) + ' s', Math.round(out.length / 1024) + ' kB');
