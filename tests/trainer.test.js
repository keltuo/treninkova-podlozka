import { describe, it, expect } from 'vitest';
import { buildWorkout, mirrorOf, recencyWeight, workoutFromSelection, allDrills, weakFootOf, autoTempo, tempoFor, beatMs, REST_SEC, MAX_DRILL_LEVEL } from '../src/domain/trainer.js';
import { getMat, patternFor } from '../src/config/mats.js';

const full = getMat('uniteam-90x60');
const dots = getMat('color-dots');
const RUNS = 200; // skládání tréninku je náhodné, vlastnosti se ověřují na mnoha pokusech
const many = (fn) => { for (let i = 0; i < RUNS; i++) fn(); };
const planned = (list) => list.reduce((a, d) => a + d.durationSec + REST_SEC + 8, 0);

describe('buildWorkout', () => {
  it('vyplní zadané minuty a nepřesáhne 14 cviků', () => many(() => {
    const w = buildWorkout(6, 5, full, 'auto', 'right');
    expect(w.length).toBeGreaterThan(0);
    expect(w.length).toBeLessThanOrEqual(14);
    expect(planned(w)).toBeGreaterThanOrEqual(6 * 60);
    // žádný cvik navíc: bez kteréhokoli cviku by čas nevyšel (pořadí je podle obtížnosti, proto se zkouší nejdelší cvik)
    expect(planned(w) - Math.max(...w.map((d) => d.durationSec + REST_SEC + 8))).toBeLessThan(6 * 60);
  }));

  it('dlouhý trénink se zastaví na 14 cvicích', () => {
    expect(buildWorkout(60, 12, full, 'auto', 'right')).toHaveLength(14);
  });

  it('ruční obtížnost je strop úrovně cviků', () => many(() => {
    for (const max of [1, 2, 3]) buildWorkout(6, 12, full, max, 'right').forEach((d) => expect(d.level).toBeLessThanOrEqual(max));
  }));

  it('automatická obtížnost roste s úrovní hráče', () => many(() => {
    buildWorkout(6, 1, full, 'auto', 'right').forEach((d) => expect(d.level).toBeLessThanOrEqual(2));
    buildWorkout(6, 3, full, 'auto', 'right').forEach((d) => expect(d.level).toBeLessThanOrEqual(3));
  }));

  it('na nejvyšší úrovni se dostane i na cviky Expert', () => {
    let seen = false;
    many(() => { if (buildWorkout(10, 12, full, 'auto', 'right').some((d) => d.level === MAX_DRILL_LEVEL)) seen = true; });
    expect(seen).toBe(true);
  });

  it('obě nohy mají stejně: cvik na jednu nohu jde vždy v páru, silnější první a slabší hned po ní', () => many(() => {
    for (const hand of ['right', 'left']) {
      const w = buildWorkout(8, 8, full, 'auto', hand);
      const strong = hand; const weak = weakFootOf(hand);
      expect(w.filter((d) => d.foot === weak).length).toBe(w.filter((d) => d.foot === strong).length);
      w.forEach((d, i) => { if (d.foot === strong) expect(w[i + 1].id).toBe(mirrorOf(d).id); });
    }
  }));

  it('trénink od čtyř cviků má vždy aspoň jeden pár na obě nohy', () => many(() => {
    for (const lvl of [1, 5, 12]) {
      const w = buildWorkout(5, lvl, full, 'auto', 'right');
      expect(w.length).toBeGreaterThanOrEqual(4);
      expect(w.some((d) => d.foot === 'left')).toBe(true);
    }
  }));

  const seeded = (seed) => { let x = seed; return () => { x = (x * 16807) % 2147483647; return x / 2147483647; }; };
  const isOther = (d) => (d.type || 'ball') !== 'ball';

  it('delší trénink má přeskok nebo krokový cvik', () => many(() => {
    expect(buildWorkout(8, 8, full, 'auto', 'right').some(isOther)).toBe(true);
  }));

  it('přeskoky a kroky nejdou po sobě, dokud je na stejné úrovni čím je oddělit', () => {
    for (let seed = 1; seed <= 400; seed++) {
      for (const [min, diff] of [[4, 2], [6, 'auto'], [10, 'auto']]) {
        const w = buildWorkout(min, 12, full, diff, 'right', { rng: seeded(seed), now: 1e12 });
        w.forEach((d, i) => {
          if (i === 0 || !isOther(d) || !isOther(w[i - 1])) return;
          // výjimka: za tímto cvikem už na jeho úrovni žádný cvik s míčem není
          expect(w.slice(i + 1).some((x) => x.level === d.level && !isOther(x)), `seed ${seed}: ${w.map((x) => x.id).join(', ')}`).toBe(false);
        });
      }
    }
  });

  it('cvik se v tréninku neopakuje, dokud je z čeho brát', () => {
    for (let seed = 1; seed <= 400; seed++) {
      for (const [min, lvl, diff] of [[4, 1, 1], [4, 1, 'auto'], [8, 5, 'auto'], [10, 12, 'auto'], [3, 3, 2]]) {
        const ids = buildWorkout(min, lvl, full, diff, 'right', { rng: seeded(seed), now: 1e12 }).map((d) => d.id);
        expect(new Set(ids).size, `seed ${seed}: ${ids.join(', ')}`).toBe(ids.length);
      }
    }
  });

  it('když cviky dojdou (malá podložka, dlouhý trénink), trénink se přesto naplní', () => {
    const w = buildWorkout(12, 12, dots, 'auto', 'right', { rng: seeded(3) });
    expect(planned(w)).toBeGreaterThanOrEqual(12 * 60);
    expect(w.filter((d) => d.foot === 'left').length).toBe(w.filter((d) => d.foot === 'right').length);
  });

  it('jde od nejlehčího po nejtěžší a končí nejtěžším cvikem', () => many(() => {
    const w = buildWorkout(10, 12, full, 'auto', 'right');
    for (let i = 1; i < w.length; i++) expect(w[i].level).toBeGreaterThanOrEqual(w[i - 1].level);
    expect(w[w.length - 1].level).toBe(Math.max(...w.map((d) => d.level)));
  }));

  it('cviky z posledního tréninku se losují výrazně méně než nikdy necvičené', () => {
    // Dvě pevné skupiny cviků, které se nepřekrývají. V historii je vždy jen jedna z nich; druhá je „nikdy necvičená“.
    // Čas i náhoda jsou pevné (jeden generátor pro všechny losy), takže výsledek je pokaždé stejný.
    const A = ['sole-taps', 'forward-back']; const B = ['diag-both', 'drag-back'];
    const seen = {}; // kolikrát který cvik padl, napříč oběma směry
    const now = 1e12; const rng = seeded(30665851); // se stejným semínkem původní podoba testu selhala
    expect(A.filter((id) => B.includes(id))).toEqual([]);
    const count = (recentIds) => {
      const history = [{ date: now - 86400000, drills: recentIds }];
      const hits = { A: 0, B: 0 };
      many(() => {
        const ids = buildWorkout(4, 3, full, 2, 'right', { history, rng, now }).map((d) => d.id);
        hits.A += A.filter((id) => ids.includes(id)).length; hits.B += B.filter((id) => ids.includes(id)).length;
        [...A, ...B].forEach((id) => { if (ids.includes(id)) seen[id] = (seen[id] || 0) + 1; });
      });
      return hits;
    };
    const afterA = count(A); // včera se cvičila skupina A
    const afterB = count(B); // a obráceně: včera skupina B
    // každý ze čtyř cviků existuje a na plné podložce opravdu padá (jinak by test nic neříkal)
    for (const id of [...A, ...B]) {
      expect(allDrills().some((d) => d.id === id), id).toBe(true);
      expect(seen[id] || 0, id).toBeGreaterThan(0);
    }
    expect(afterA.B, JSON.stringify(afterA)).toBeGreaterThan(afterA.A * 1.5);
    expect(afterB.A, JSON.stringify(afterB)).toBeGreaterThan(afterB.B * 1.5);
  });

  it('váha podle historie: poslední trénink má pauzu, dlouho necvičené přednost', () => {
    const now = 1e12; const day = 86400000;
    const h = [{ date: now - day, drills: ['a'] }, { date: now - 2 * day, drills: ['b'] }, { date: now - 3 * day, drills: ['c'] }, { date: now - 30 * day, drills: ['d'] }];
    const w = (id) => recencyWeight(id, h, now);
    expect(w('a')).toBeLessThan(w('b'));
    expect(w('b')).toBeLessThan(w('c'));
    expect(w('c')).toBeLessThan(w('d'));
    expect(w('nikdy')).toBeGreaterThan(w('d'));
  });

  it('se stejnou náhodou a historií vyjde stejný trénink', () => {
    const seq = () => { let x = 7; return () => { x = (x * 16807) % 2147483647; return x / 2147483647; }; };
    const a = buildWorkout(8, 6, full, 'auto', 'right', { rng: seq(), now: 1e12 }).map((d) => d.id);
    expect(buildWorkout(8, 6, full, 'auto', 'right', { rng: seq(), now: 1e12 }).map((d) => d.id)).toEqual(a);
  });

  it('každý cvik se během mnoha tréninků objeví a obě nohy vyjdou celkově nastejno', () => {
    const seen = new Map(); let L = 0; let R = 0;
    many(() => buildWorkout(10, 12, full, 'auto', 'right').forEach((d) => { seen.set(d.id, (seen.get(d.id) || 0) + 1); if (d.foot === 'left') L++; if (d.foot === 'right') R++; }));
    const usable = allDrills().filter((d) => patternFor(d, full));
    expect(usable.filter((d) => !seen.has(d.id)).map((d) => d.id)).toEqual([]);
    expect(L).toBe(R);
    expect(L).toBeGreaterThan(RUNS); // v průměru víc než jeden pár na trénink
  });

  it('vybírá jen cviky, které jdou zacvičit na zvolené podložce', () => many(() => {
    buildWorkout(8, 12, dots, 'auto', 'right').forEach((d) => expect(patternFor(d, dots), d.id).toBeTruthy());
  }));

  it('když krátký trénink nepotřebuje opakování, žádný cvik se neopakuje', () => many(() => {
    const w = buildWorkout(4, 12, full, 'auto', 'right');
    expect(new Set(w.map((d) => d.id)).size).toBe(w.length);
  }));
});

describe('workoutFromSelection', () => {
  const ids = ['sole-taps', 'side-push-left', 'drag-back'];

  it('opakuje vybrané cviky v pořadí knihovny, dokud nevyplní čas', () => {
    const w = workoutFromSelection(ids, 6);
    const order = allDrills().filter((d) => ids.includes(d.id)).map((d) => d.id);
    w.forEach((d, i) => expect(d.id).toBe(order[i % order.length]));
    expect(planned(w)).toBeGreaterThanOrEqual(6 * 60);
    expect(w.length).toBeLessThanOrEqual(14);
  });

  it('každý vybraný cvik zazní aspoň jednou, i když je čas krátký', () => {
    expect(workoutFromSelection(ids, 1).map((d) => d.id).sort()).toEqual([...ids].sort());
  });

  it('prázdný nebo neznámý výběr dá prázdný trénink', () => {
    expect(workoutFromSelection([], 6)).toEqual([]);
    expect(workoutFromSelection(['neexistuje'], 6)).toEqual([]);
  });
});

describe('tempo', () => {
  it('automatické tempo začíná na 0,65× a končí na 1,15×', () => {
    expect(autoTempo(1)).toBe(0.65);
    expect(autoTempo(12)).toBe(1.15);
    for (let l = 1; l < 12; l++) expect(autoTempo(l + 1)).toBeGreaterThanOrEqual(autoTempo(l));
  });

  it('ruční tempo má přednost před automatickým', () => {
    expect(tempoFor({ tempoMode: 'manual', tempoMul: 0.8 }, 12)).toBe(0.8);
    expect(tempoFor({ tempoMode: 'auto', tempoMul: 0.8 }, 12)).toBe(1.15);
  });

  it('délka úderu vychází z tempa cviku a násobku', () => {
    expect(beatMs({ tempoBpm: 60 })).toBe(1000);
    expect(beatMs({ tempoBpm: 60 }, 2)).toBe(500);
  });
});
