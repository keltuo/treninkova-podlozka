import drills from '../content/drills.json';
import { patternFor } from '../config/mats.js';

export const allDrills = () => drills;
export const REST_SEC = 15;

/** Slabší noha podle dominantní ruky/nohy hráče: pravák → levá noha, levák → pravá. */
export const weakFootOf = (hand) => (hand === 'left' ? 'right' : 'left');

/** Čas, který cvik zabere v plánu tréninku: cvik + pauza + ukázka a odpočet. */
const slotSec = (d) => d.durationSec + REST_SEC + 8;
const MAX_DRILLS = 14;
const typeOf = (d) => d.type || 'ball';

/** Zrcadlový cvik na druhou nohu (drag-back-left ↔ drag-back-right), pokud existuje. */
export function mirrorOf(d, list = drills) {
  const m = /^(.*)-(left|right)$/.exec(d.id);
  if (!m || d.foot === 'both') return null;
  return list.find((x) => x.id === `${m[1]}-${m[2] === 'left' ? 'right' : 'left'}`) || null;
}

/**
 * Jak moc se má cvik losovat podle historie hráče: co bylo v posledním tréninku, má pauzu; co dlouho nebylo nebo
 * ještě nikdy, má přednost. history = záznamy tréninků od nejnovějšího ({ date, drills: [id] }).
 */
export function recencyWeight(id, history = [], now = Date.now()) {
  const idx = history.findIndex((e) => (e.drills || []).includes(id));
  if (idx < 0) return 1.6;            // ještě nikdy
  if (idx === 0) return 0.25;         // v posledním tréninku
  if (idx === 1) return 0.55;         // v předposledním
  const days = (now - history[idx].date) / 86400000;
  return Math.min(1.5, 0.8 + days / 14);
}

/**
 * Sestaví trénink. Los zůstává, ale má řád:
 *  - cviky na jednu nohu chodí vždy v páru (nejdřív silnější noha, hned potom slabší), takže obě nohy mají stejně;
 *  - delší trénink má aspoň jeden pár na obě nohy a aspoň jeden přeskok nebo krokový cvik (když je úroveň a podložka nabízejí);
 *  - cviky z posledních tréninků se losují méně, dlouho necvičené víc (opts.history);
 *  - pořadí jde od nejlehčího po nejtěžší, trénink končí nejtěžším cvikem.
 * difficulty: 'auto' (podle levelu hráče) nebo 1/2/3 = nejvýše tato úroveň cviků. hand: 'right' | 'left' (silnější noha).
 * opts: { history, rng, now } – rng je vyměnitelná náhoda (testy).
 */
export function buildWorkout(minutes, playerLevel = 1, mat, difficulty = 'auto', hand = 'right', opts = {}) {
  const { history = [], rng = Math.random, now = Date.now() } = opts;
  const maxLevel = difficulty === 'auto' ? Math.min(MAX_DRILL_LEVEL, Math.ceil(playerLevel / 2) + 1) : Number(difficulty);
  const pool = drills.filter((d) => d.level <= maxLevel && (!mat || patternFor(d, mat)));
  if (!pool.length) return [];
  const strong = hand === 'left' ? 'left' : 'right';

  // jednotky losu: cvik na obě nohy sám, cvik na jednu nohu jen spolu se zrcadlovým (silnější noha první)
  const units = [];
  for (const d of pool) {
    if (d.foot === 'both') { units.push([d]); continue; }
    if (d.foot !== strong) continue;
    const m = mirrorOf(d, pool);
    if (m) units.push([d, m]);
  }
  // podložka, na které nejde ani jeden cvik na obě nohy a žádný celý pár: vezme se, co je
  if (!units.length) pool.forEach((d) => units.push([d]));

  // v automatickém režimu dostává začátečník víc lehčích cviků
  const lowBias = (d) => (difficulty === 'auto' ? 1 + Math.max(0, maxLevel - d.level) * 0.35 : 1);
  const weight = (unit) => lowBias(unit[0]) * Math.min(...unit.map((d) => recencyWeight(d.id, history, now)));
  // vážený los bez vracení: klíč = náhoda^(1/váha), řadí se sestupně
  const order = units.map((unit) => ({ unit, k: Math.pow(rng(), 1 / weight(unit)) })).sort((x, y) => y.k - x.k).map((x) => x.unit);

  const target = minutes * 60;
  const expected = Math.min(MAX_DRILLS, Math.ceil(target / 63)); // přibližný počet cviků (průměrný cvik s pauzou ~63 s)
  // zaručená skladba: nejlépe vylosovaný pár a nejlépe vylosovaný přeskok/krok jdou dopředu, aby se do tréninku dostaly
  const promote = (test) => { const i = order.findIndex(test); if (i > 0) order.unshift(order.splice(i, 1)[0]); };
  if (expected >= 5) promote((unit) => typeOf(unit[0]) !== 'ball');
  if (expected >= 3) promote((unit) => unit.length === 2);

  const picked = [];
  let total = 0; let count = 0;
  const singles = order.filter((unit) => unit.length === 1);
  let i = 0; let guard = 0;
  while (total < target && count < MAX_DRILLS && guard++ < 200) {
    let unit = order[i % order.length]; i++;
    if (unit.length === 2) {
      // pár se bere jen celý: když na druhý cvik nezbývá čas nebo místo, vezme se místo něj samostatný cvik
      const fits = count + 2 <= MAX_DRILLS && total + slotSec(unit[0]) < target;
      if (!fits) { if (!singles.length) break; unit = singles[(i + guard) % singles.length]; }
    }
    picked.push(unit);
    unit.forEach((d) => { total += slotSec(d); count++; });
  }

  // od nejlehčího po nejtěžší (uvnitř úrovně zůstává pořadí z losu); přeskoky a kroky ne hned po sobě
  const sorted = picked.map((unit, n) => ({ unit, n })).sort((x, y) => x.unit[0].level - y.unit[0].level || x.n - y.n).map((x) => x.unit);
  for (let k = 1; k < sorted.length; k++) {
    if (typeOf(sorted[k][0]) === 'ball' || typeOf(sorted[k - 1][0]) === 'ball') continue;
    const j = sorted.findIndex((unit, x) => x > k && unit[0].level === sorted[k][0].level && typeOf(unit[0]) === 'ball');
    if (j > 0) [sorted[k], sorted[j]] = [sorted[j], sorted[k]];
  }
  return sorted.flat();
}

/** Délka jednoho úderu v ms (mul = násobek tempa z nastavení). */
export const beatMs = (d, mul = 1) => Math.round(60000 / (d.tempoBpm * mul));

export const MAX_DRILL_LEVEL = 4;
export const LEVEL_NAMES = { 1: "Začátečník", 2: "Pokročilý", 3: "Těžké", 4: "Expert" };

/** Automatické tempo podle levelu hráče: nováček je pomalejší (0,65×), s každým levelem rychleji až 1,15×. */
export const autoTempo = (level) => Math.round(Math.min(1.15, 0.65 + 0.06 * (Math.max(1, level) - 1)) * 100) / 100;
/** Výsledné tempo: ruční násobek z nastavení, nebo automatické podle levelu. */
export const tempoFor = (settings, level) => (settings.tempoMode === "manual" ? settings.tempoMul : autoTempo(level));
export const tempoLabel = (mul) => (mul < 0.8 ? "Pomalu" : mul < 1.05 ? "Střední tempo" : "Rychle");
export const TYPE_NAMES = { ball: 'Míč', jump: 'Přeskoky', step: 'Kroky' };
export const drillType = (d) => d.type || 'ball';

/** Trénink z vlastního výběru: vybrané cviky v pořadí knihovny, opakují se (kola), dokud se nevyplní zadané minuty. */
export function workoutFromSelection(ids, minutes) {
  const chosen = drills.filter((d) => ids.includes(d.id));
  if (!chosen.length) return [];
  const list = [];
  let total = 0;
  while (total < minutes * 60 && list.length < 14) {
    for (const d of chosen) {
      if (list.length >= 14 || (total >= minutes * 60 && list.length >= chosen.length)) break;
      list.push(d);
      total += d.durationSec + REST_SEC + 8;
    }
  }
  return list;
}
