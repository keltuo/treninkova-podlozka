import { describe, it, expect } from 'vitest';
import { buildWorkout, workoutFromSelection, allDrills, weakFootOf, autoTempo, tempoFor, beatMs, REST_SEC, MAX_DRILL_LEVEL } from '../src/domain/trainer.js';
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
    expect(planned(w.slice(0, -1))).toBeLessThan(6 * 60); // žádný cvik navíc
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

  it('slabší noha tvoří nejvýš pětinu tréninku, pro praváka i leváka', () => many(() => {
    for (const hand of ['right', 'left']) {
      const w = buildWorkout(8, 8, full, 'auto', hand);
      const weak = w.filter((d) => d.foot === weakFootOf(hand)).length;
      expect(weak / w.length).toBeLessThanOrEqual(0.2);
    }
  }));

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
