// Syntetizuje hudební smyčku na pozadí tréninku do assets/audio/music/bg_main.wav (bez externích souborů a autorských práv).
// Svižný stadionový podklad: buben na každou dobu, tlesknutí na druhou a čtvrtou, činelka mezi dobami,
// běžící bas, krátké „dechové“ akordy a jednoduchý motiv. Tempo 124 úderů za minutu, postup Am – F – C – G.
// Smyčka navazuje bez švu: všechno se do bufferu míchá „dokola“ (index modulo délka), takže dozvuk konce přechází do začátku.
import fs from 'node:fs';

const SR = 22050;
const OUT = 'assets/audio/music';
const BPM = 124;
const BEAT = 60 / BPM;
const BAR = 4 * BEAT;
const N = (n) => 440 * Math.pow(2, (n - 69) / 12); // MIDI nota → Hz
const TAU = 2 * Math.PI;

// dva takty na akord; stab = akord pro „dechy“, bass = základní tón, riff = motiv (osminy, null = pauza)
const CHORDS = [
  { stab: [57, 60, 64], bass: 33, riff: [69, null, 72, 69, 76, null, 72, null, 69, null, 72, 76, 74, null, 72, null] }, // Am
  { stab: [53, 57, 60], bass: 29, riff: [65, null, 69, 65, 72, null, 69, null, 65, null, 69, 72, 70, null, 69, null] }, // F
  { stab: [55, 60, 64], bass: 36, riff: [67, null, 72, 67, 76, null, 72, null, 67, null, 72, 76, 74, null, 72, null] }, // C
  { stab: [55, 59, 62], bass: 31, riff: [67, null, 71, 67, 74, null, 71, null, 67, null, 71, 74, 76, null, 74, null] }, // G
];
const BARS = CHORDS.length * 2;
const LEN = Math.round(BARS * BAR * SR);
const buf = new Float32Array(LEN);
/** Přimíchá zvuk od času t0 po dobu dur; co přesáhne konec, pokračuje od začátku smyčky. */
const mix = (t0, dur, fn) => { const s0 = Math.round(t0 * SR); const n = Math.round(dur * SR); for (let i = 0; i < n; i++) buf[(s0 + i) % LEN] += fn(i / SR, i); };

// šum se stálým semínkem, ať skript dává pokaždé stejný soubor
let seed = 20261213;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2147483648 - 1; };
const NOISE = Float32Array.from({ length: SR }, rnd);
const noise = (i) => NOISE[i % SR];
const hiss = (i) => NOISE[i % SR] - NOISE[(i + 1) % SR]; // rozdíl sousedních vzorků = jen výšky

const kick = (t0, gain = 1) => mix(t0, 0.32, (t) => Math.sin(TAU * (48 * t + (115 / 28) * (1 - Math.exp(-28 * t)))) * Math.exp(-t * 11) * Math.min(1, t / 0.002) * 0.9 * gain);
const clap = (t0, gain = 1) => [0, 0.011, 0.023].forEach((d, k) => mix(t0 + d, 0.2, (t, i) => (0.6 * noise(i + k * 977) + 0.7 * hiss(i + k * 131)) * Math.exp(-t * (k === 2 ? 16 : 55)) * 0.34 * gain));
const hat = (t0, gain = 1) => mix(t0, 0.07, (t, i) => hiss(i + Math.round(t0 * 7919)) * Math.exp(-t * 70) * 0.16 * gain);
// bas: pár harmonických místo ostré pily, aby na malém reproduktoru tabletu nezmizel
const bass = (t0, note, dur) => { const f = N(note); mix(t0, dur, (t) => (Math.sin(TAU * f * t) + 0.5 * Math.sin(TAU * 2 * f * t) + 0.22 * Math.sin(TAU * 3 * f * t)) * Math.min(1, t / 0.006) * Math.exp(-t * 5) * Math.min(1, (dur - t) / 0.02) * 0.3); };
// „dechy“: krátký úder akordu s rychlým náběhem a světlejším začátkem
const stab = (t0, notes, dur, gain = 1) => notes.forEach((n) => { const f = N(n); mix(t0, dur, (t) => { let v = 0; for (let h = 1; h <= 5; h++) v += Math.sin(TAU * f * h * t) / h * Math.exp(-t * (h - 1) * 3); return v * Math.min(1, t / 0.012) * Math.exp(-t * 4.5) * Math.min(1, (dur - t) / 0.03) * 0.15 * gain; }); });
// motiv: krátké zvonivé tóny, tiché, aby nerušily hlas Trenéra
const lead = (t0, note) => { const f = N(note); mix(t0, 0.5, (t) => (Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * 2 * f * t)) * Math.min(1, t / 0.005) * Math.exp(-t * 7) * 0.12); };

CHORDS.forEach((c, ci) => {
  for (let bar = 0; bar < 2; bar++) {
    const t0 = (ci * 2 + bar) * BAR;
    const last = ci === CHORDS.length - 1 && bar === 1; // poslední takt smyčky: přechod zpět na začátek
    for (let b = 0; b < 4; b++) {
      kick(t0 + b * BEAT);
      if (b % 2 === 1) clap(t0 + b * BEAT);
      hat(t0 + (b + 0.5) * BEAT);                       // činelka mezi dobami
      if (b === 3) hat(t0 + (b + 0.75) * BEAT, 0.6);
    }
    if (last) { kick(t0 + 3.5 * BEAT, 0.8); clap(t0 + 3.5 * BEAT, 0.7); clap(t0 + 3.75 * BEAT, 0.8); }
    // běžící bas v osminách: základní tón, na lehké doby o oktávu výš
    for (let e = 0; e < 8; e++) bass(t0 + e * BEAT / 2, c.bass + (e % 2 ? 12 : 0) + (e === 7 && bar === 1 ? 7 - 12 : 0), BEAT / 2 * 0.92);
    // akordy: synkopovaný rytmus (1, „a“ druhé, 4)
    [[0, 0.55, 1], [1.5, 0.4, 0.8], [3, 0.5, 0.9]].forEach(([b, dur, g]) => stab(t0 + b * BEAT, c.stab, dur * BEAT + 0.12, g));
    // motiv jen v druhém taktu akordu, ať se podklad střídá
    if (bar === 1) c.riff.slice(0, 8).forEach((n, e) => { if (n) lead(t0 + e * BEAT / 2, n); });
    else c.riff.slice(8).forEach((n, e) => { if (n && e % 2 === 0) lead(t0 + e * BEAT / 2, n); });
  }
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
console.log('bg_main', (LEN / SR).toFixed(2) + ' s', BPM + ' BPM', Math.round(out.length / 1024) + ' kB');
