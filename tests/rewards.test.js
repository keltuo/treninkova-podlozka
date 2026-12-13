import { describe, it, expect } from 'vitest';
import { REWARDS, statsOf, isUnlocked, rewardProgress, nextXpReward, unlockedRewards } from '../src/domain/rewards.js';
import { allDrills } from '../src/domain/trainer.js';
import { getMat, patternFor } from '../src/config/mats.js';

const reward = (id) => REWARDS.find((r) => r.id === id);
const day = (y, m, d, hour = 12) => new Date(y, m - 1, d, hour).getTime();
/** Jeden trénink v historii. */
const entry = (drills, date = day(2026, 11, 2), extra = {}) => ({ date, drills, stars: 3, durationSec: 60, ...extra });
const playable = (mat) => allDrills().filter((d) => patternFor(d, mat)).map((d) => d.id);

describe('odměna Mistr cviků (drl-all)', () => {
  const master = reward('drl-all');
  const full = getMat('uniteam-90x60');
  const dots = getMat('color-dots');

  it('na plné podložce vyžaduje všechny cviky z knihovny', () => {
    const ids = allDrills().map((d) => d.id);
    const almost = statsOf([entry(ids.slice(1))], 'right', {}, full);
    expect(rewardProgress(master, 0, almost)).toEqual({ value: ids.length - 1, need: ids.length });
    expect(isUnlocked(master, 0, almost)).toBe(false);
    expect(isUnlocked(master, 0, statsOf([entry(ids)], 'right', {}, full))).toBe(true);
  });

  it('na podložce s méně zónami stačí cviky, které na ní jdou zacvičit', () => {
    const ids = playable(dots);
    expect(ids.length).toBeLessThan(allDrills().length);
    const st = statsOf([entry(ids)], 'right', {}, dots);
    expect(rewardProgress(master, 0, st)).toEqual({ value: ids.length, need: ids.length });
    expect(isUnlocked(master, 0, st)).toBe(true);
  });

  it('cvik z jiné podložky chybějící cvik nenahradí', () => {
    const ids = playable(dots);
    const foreign = allDrills().find((d) => !ids.includes(d.id)).id;
    const missingOne = ids.filter((id) => id !== 'sole-taps');
    const before = statsOf([entry([...missingOne, foreign])], 'right', {}, dots);
    expect(rewardProgress(master, 0, before)).toEqual({ value: ids.length - 1, need: ids.length });
    expect(isUnlocked(master, 0, before)).toBe(false);
    const after = statsOf([entry([...missingOne, foreign]), entry(['sole-taps'])], 'right', {}, dots);
    expect(isUnlocked(master, 0, after)).toBe(true);
  });

  it('ostatní odměny za různé cviky počítají cviky ze všech podložek', () => {
    const ids = playable(dots);
    const foreign = allDrills().find((d) => !ids.includes(d.id)).id;
    const st = statsOf([entry([...ids, foreign])], 'right', {}, dots);
    expect(st.drills).toBe(ids.length + 1);
    expect(isUnlocked(reward('drl-20'), 0, st)).toBe(ids.length + 1 >= 20);
  });

  it('bez zadané podložky se počítá celá knihovna', () => {
    const ids = allDrills().map((d) => d.id);
    expect(rewardProgress(master, 0, statsOf([entry(ids)], 'right', {})).need).toBe(ids.length);
  });
});

describe('statistiky z historie', () => {
  it('prázdná historie dává nuly', () => {
    const st = statsOf([], 'right', {});
    expect(st).toMatchObject({ trainings: 0, streak: 0, days: 0, minutes: 0, drills: 0, early: 0, weak: 0 });
    expect(unlockedRewards(0, st)).toEqual([]);
  });

  it('série je nejdelší řada dnů po sobě, i přes hranici měsíce', () => {
    const hist = [day(2026, 10, 30), day(2026, 10, 31), day(2026, 11, 1), day(2026, 11, 5), day(2026, 11, 6)].map((t) => entry([], t));
    const st = statsOf(hist, 'right', {});
    expect(st.streak).toBe(3);
    expect(st.days).toBe(5);
  });

  it('dva tréninky v jednom dni jsou jeden den', () => {
    const st = statsOf([entry([], day(2026, 11, 2, 10)), entry([], day(2026, 11, 2, 17))], 'right', {});
    expect(st).toMatchObject({ trainings: 2, days: 1, streak: 1 });
  });

  it('slabší noha se řídí silnější nohou hráče', () => {
    const left = allDrills().find((d) => (d.type || 'ball') === 'ball' && d.foot === 'left').id;
    expect(statsOf([entry([left])], 'right', {}).weak).toBe(1);
    expect(statsOf([entry([left])], 'left', {}).weak).toBe(0);
  });

  it('ranní trénink, minuty a tři hvězdy', () => {
    const st = statsOf([entry([], day(2026, 11, 2, 8), { durationSec: 90 }), entry([], day(2026, 11, 3, 15), { durationSec: 150, stars: 2 })], 'right', {});
    expect(st).toMatchObject({ early: 1, minutes: 4, stars3: 1 });
  });

  it('zápasy, karty a výzvy se berou z profilu', () => {
    const st = statsOf([], 'right', { matches: 3, matchWins: 2, records: { a: 5 }, cards: { messi: 2, pele: 1 }, challengeCount: 4, warmupCount: 6 });
    expect(st).toMatchObject({ matches: 3, wins: 2, records: 1, cards: 2, challenges: 4, warmups: 6 });
  });
});

describe('odměny za XP', () => {
  it('odemykají se přesně na prahu', () => {
    const st = statsOf([], 'right', {});
    expect(isUnlocked(reward('xp-50'), 49, st)).toBe(false);
    expect(isUnlocked(reward('xp-50'), 50, st)).toBe(true);
  });

  it('nejbližší odměna a postup k ní', () => {
    expect(nextXpReward(0)).toMatchObject({ reward: { id: 'xp-20' }, remaining: 20, progress: 0 });
    const nx = nextXpReward(35); // mezi 20 a 50
    expect(nx.reward.id).toBe('xp-50');
    expect(nx.remaining).toBe(15);
    expect(nx.progress).toBeCloseTo(0.5);
  });

  it('po poslední odměně už žádná další není', () => {
    const top = Math.max(...REWARDS.filter((r) => r.unit === 'xp').map((r) => r.need));
    expect(nextXpReward(top)).toBeNull();
  });
});

describe('seznam odměn', () => {
  it('má jedinečná ID a kladné prahy', () => {
    expect(new Set(REWARDS.map((r) => r.id)).size).toBe(REWARDS.length);
    REWARDS.forEach((r) => expect(r.need, r.id).toBeGreaterThan(0));
  });

  it('každá odměna za různé cviky je na plné podložce dosažitelná', () => {
    REWARDS.filter((r) => r.unit === 'drills').forEach((r) => expect(r.need, r.id).toBeLessThanOrEqual(allDrills().length));
  });
});
