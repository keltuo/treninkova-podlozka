// Pravidla Zápasu oddělená od obrazovky (src/screens/match.js), aby šla testovat bez prohlížeče.
export const ROUNDS = 5;        // kol v části „Kola“
export const ROUND_SEC = 8;     // limit jednoho kola
export const TIMED_SEC = 30;    // délka cviku na čas
export const PREP_SEC = 5;      // příprava před každou částí (mimo měřený čas): 2 s „Připrav se“ + 3-2-1
export const ARM_MS = 800;      // tak dlouho po zavolání čísla tlačítka nereagují (zdvojený stisk OK nesmí připsat body)
export const FAST_SEC = 3.5;    // do tohoto času 3 body
export const MID_SEC = 6;       // do tohoto času 2 body, do limitu 1 bod

export const SELF_POINTS = 2;   // hráč bez rozhodčího: zásah má pevnou cenu, cesta k ovladači se nepočítá

/**
 * Body za zásah. S rozhodčím ('ref') rozhoduje čas od zavolání čísla a po limitu není nic.
 * Bez rozhodčího ('self') se hodnotí jen přesnost: hráč si zásah potvrzuje sám, až dojde k ovladači.
 */
export const roundPoints = (sec, judge = 'ref') => (judge === 'self' ? SELF_POINTS : sec >= ROUND_SEC ? 0 : sec < FAST_SEC ? 3 : sec < MID_SEC ? 2 : 1);
export const maxRoundPoints = (judge = 'ref') => ROUNDS * (judge === 'self' ? SELF_POINTS : 3);
/** Úspěšnost v procentech (celé číslo). */
export const hitRate = (hits, rounds = ROUNDS) => (rounds > 0 ? Math.round((hits / rounds) * 100) : 0);
/** Porovnání s osobním rekordem cviku na čas (prev = rekord před zápasem). */
export const recordNote = (count, prev) => (count > prev ? (prev > 0 ? `Nový rekord! (dřív ${prev})` : 'Nový rekord!') : count === prev ? `Vyrovnaný rekord ${prev}` : `Rekord ${prev}, chybělo ${prev - count}`);

/** Části zápasu v pořadí, v jakém se hrají. */
export const phasesFor = (mode) => (mode === 'rounds' ? ['rounds'] : mode === 'timed' ? ['timed'] : ['rounds', 'timed']);

/** Čísla pro Kola: n zón, žádná dvakrát po sobě. Losují se jednou na zápas, takže oba hráči mají stejnou sadu. */
export function pickZones(ids, n = ROUNDS, rnd = Math.random) {
  const out = [];
  if (!ids.length) return out;
  while (out.length < n) {
    const rest = ids.length > 1 ? ids.filter((z) => z !== out[out.length - 1]) : ids;
    out.push(rest[Math.min(rest.length - 1, Math.floor(rnd() * rest.length))]);
  }
  return out;
}

export const matchScore = (mode, points, count) => (mode === 'timed' ? 0 : points) + (mode === 'rounds' ? 0 : count);
export const matchXp = (score) => Math.min(60, 8 + score);

/** Co se u cviku na čas počítá jako jedno opakování. */
export const repetitionHint = (pattern) => (new Set(pattern || []).size <= 1
  ? 'Jedno opakování = jeden dotyk míče.'
  : 'Jedno opakování = míč projde celou cestu z nákresu a vrátí se na začátek.');
