// Malý generátor QR kódu (bez knihovny): bajtový režim, úroveň oprav L, verze 1–5 (jeden blok, do 106 bajtů textu).
// Stačí na adresu stránky s vydáním, kterou si rodič z televize načte telefonem (Rodiče → Aktualizace).
const CAP = [null, [19, 7], [34, 10], [55, 15], [80, 20], [108, 26]]; // verze -> [datová slova, opravná slova]

// GF(256), primitivní polynom 0x11d
const EXP = new Uint8Array(512); const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

/** Opravná slova Reed–Solomon pro jeden blok. */
export function rsEncode(data, n) {
  let gen = [1];
  for (let i = 0; i < n; i++) { const next = new Array(gen.length + 1).fill(0); gen.forEach((g, j) => { next[j] ^= g; next[j + 1] ^= mul(g, EXP[i]); }); gen = next; }
  const rem = new Array(n).fill(0);
  for (const d of data) {
    const f = d ^ rem.shift(); rem.push(0);
    for (let j = 0; j < n; j++) rem[j] ^= mul(gen[j + 1], f);
  }
  return rem;
}

/** Text → matice modulů (true = tmavý). Vyhodí chybu, když se text nevejde. */
export function qrMatrix(text) {
  const bytes = [...new TextEncoder().encode(text)];
  const ver = CAP.findIndex((c) => c && bytes.length + 2 <= c[0]);
  if (ver < 1) throw new Error('QR: text je příliš dlouhý');
  const [nData, nEc] = CAP[ver];
  // bitový proud: režim 0100, délka (8 bitů), data, ukončení, doplnění na bajt a střídavé výplně
  const bits = [];
  const push = (v, len) => { for (let i = len - 1; i >= 0; i--) bits.push((v >>> i) & 1); };
  push(4, 4); push(bytes.length, 8); bytes.forEach((b) => push(b, 8));
  push(0, Math.min(4, nData * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
  for (let pad = 0xec; data.length < nData; pad ^= 0xec ^ 0x11) data.push(pad);
  const words = [...data, ...rsEncode(data, nEc)];

  const size = 17 + 4 * ver;
  const m = Array.from({ length: size }, () => new Array(size).fill(false));
  const fn = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (x, y, dark) => { if (x >= 0 && y >= 0 && x < size && y < size) { m[y][x] = !!dark; fn[y][x] = true; } };
  // hledací vzory s oddělovačem
  const finder = (cx, cy) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)); set(cx + dx, cy + dy, d !== 2 && d !== 4); } };
  finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
  // synchronizační pruhy
  for (let i = 8; i < size - 8; i++) { set(i, 6, i % 2 === 0); set(6, i, i % 2 === 0); }
  // zarovnávací vzor (verze 2–5 mají jediný, vpravo dole)
  if (ver >= 2) { const c = size - 7; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(c + dx, c + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }
  // formát: úroveň L (01), maska 0; 15 bitů s opravou BCH
  const fdata = (1 << 3) | 0; let rem = fdata;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  const fbits = ((fdata << 10) | rem) ^ 0x5412;
  const fb = (i) => ((fbits >>> i) & 1) === 1;
  for (let i = 0; i <= 5; i++) set(8, i, fb(i));
  set(8, 7, fb(6)); set(8, 8, fb(7)); set(7, 8, fb(8));
  for (let i = 9; i < 15; i++) set(14 - i, 8, fb(i));
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, fb(i));
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, fb(i));
  set(8, size - 8, true);
  // data cik-cak odspodu zprava, po dvojicích sloupců; maska 0 obrací moduly, kde je (x + y) sudé
  let k = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
      const x = right - j; const up = ((right + 1) & 2) === 0; const y = up ? size - 1 - vert : vert;
      if (fn[y][x]) continue;
      const bit = k < words.length * 8 ? (words[k >>> 3] >>> (7 - (k & 7))) & 1 : 0; k++;
      m[y][x] = (bit === 1) !== ((x + y) % 2 === 0);
    }
  }
  return m;
}

/** QR kód jako SVG (bílý podklad s klidovou zónou, ostré hrany). */
export function qrSvg(text, { quiet = 4 } = {}) {
  const m = qrMatrix(text); const n = m.length + quiet * 2;
  let d = '';
  m.forEach((row, y) => row.forEach((on, x) => { if (on) d += `M${x + quiet} ${y + quiet}h1v1h-1z`; }));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="QR kód"><rect width="${n}" height="${n}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
