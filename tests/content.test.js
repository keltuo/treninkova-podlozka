// Obsah a soubory musí sedět: chybějící nahrávka nebo fotka se jinak projeví až tichem nebo prázdnou kartou v aplikaci.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import drills from '../src/content/drills.json';
import phrases from '../src/content/phrases.json';
import cards from '../src/content/cards.json';
import { listMats, getMat, patternFor, DEFAULT_MAT_ID } from '../src/config/mats.js';

const voice = (key) => fs.existsSync(`assets/audio/voice/trener/${key}.wav`);

describe('cviky', () => {
  it('mají jedinečná ID a úroveň 1 až 4', () => {
    expect(new Set(drills.map((d) => d.id)).size).toBe(drills.length);
    drills.forEach((d) => { expect(d.level, d.id).toBeGreaterThanOrEqual(1); expect(d.level, d.id).toBeLessThanOrEqual(4); });
  });

  it('všechny jdou zacvičit na výchozí podložce', () => {
    const mat = getMat(DEFAULT_MAT_ID);
    drills.forEach((d) => expect(patternFor(d, mat), d.id).toBeTruthy());
  });

  it('každý má nahraný název a zadání', () => {
    const missing = drills.flatMap((d) => [`drill_${d.id}`, `task_${d.id}`]).filter((k) => !voice(k));
    expect(missing).toEqual([]);
  });
});

describe('hlášky Trenéra', () => {
  it('každá hláška má nahrávku', () => {
    const keys = [...Object.keys(phrases.fixed), ...Object.entries(phrases.groups).flatMap(([g, list]) => list.map((_, i) => `${g}_${i + 1}`))];
    expect(keys.filter((k) => !voice(k))).toEqual([]);
  });
});

describe('podložky', () => {
  it('každá má aspoň jeden cvik první úrovně, jinak by nováček neměl co trénovat', () => {
    listMats().forEach((m) => expect(drills.some((d) => d.level === 1 && patternFor(d, m)), m.id).toBe(true));
  });
});

describe('karty', () => {
  it('mají jedinečná ID', () => {
    expect(new Set(cards.map((c) => c.id)).size).toBe(cards.length);
  });

  it('každá uvedená fotka existuje', () => {
    expect(cards.filter((c) => c.photo && !fs.existsSync(`assets/img/cards/${c.photo}`)).map((c) => c.id)).toEqual([]);
  });
});
