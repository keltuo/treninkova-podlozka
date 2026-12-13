// Slučování dat ze dvou zařízení při obnově ze zálohy. Hlavní pravidlo: nic se neztratí a nic se nezapočítá dvakrát.
import { describe, it, expect } from 'vitest';
import { buildBackup, parseBackup, mergeBackup, mergeProfile, describeReport, backupFileName, BACKUP_APP } from '../src/domain/backup.js';

const player = (id, name, extra = {}) => ({ id, name, xp: 0, level: 1, createdAt: 1000, updatedAt: 1000, ...extra });
const training = (id, profileId, xp = 30) => ({ id, profileId, date: 5000, xp, durationSec: 60, drills: ['sole-taps'], stars: 3 });
const state = (profiles, history = [], customWorkouts = []) => ({ profiles, history, customWorkouts });
const roundTrip = (s) => parseBackup(JSON.stringify(buildBackup(s)));

describe('stejný hráč na dvou zařízeních (stejné ID)', () => {
  // společný základ: 1 trénink za 30 XP; pak každé zařízení přidalo svůj
  const base = training('t0', 'p1');
  const tv = state([player('p1', 'Jakub', { xp: 60 })], [base, training('tTv', 'p1')]);
  const tablet = state([player('p1', 'Jakub', { xp: 70 })], [base, training('tTab', 'p1', 40)]);

  it('historie se sjednotí a XP odpovídá všem tréninkům', () => {
    const out = mergeBackup(tv, tablet);
    expect(out.history.map((e) => e.id).sort()).toEqual(['t0', 'tTab', 'tTv']);
    expect(out.profiles).toHaveLength(1);
    expect(out.profiles[0].xp).toBe(100); // 30 + 30 + 40
    expect(out.report).toMatchObject({ merged: ['Jakub'], added: [], trainings: 1 });
  });

  it('výsledek je stejný z obou stran', () => {
    expect(mergeBackup(tablet, tv).profiles[0].xp).toBe(100);
  });

  it('opakované načtení stejné zálohy nic nezmění', () => {
    const once = mergeBackup(tv, tablet);
    const twice = mergeBackup(state(once.profiles, once.history), tablet);
    expect(twice.profiles[0].xp).toBe(100);
    expect(twice.history).toHaveLength(3);
    expect(twice.report.trainings).toBe(0);
  });

  it('XP mimo tréninky (zápasy, výzvy) se nikdy nezapočítá dvakrát', () => {
    // obě strany mají navíc 20 XP mimo tréninky: započítá se jen z jedné strany, druhých 20 XP se nepřičte (známé omezení)
    const a = state([player('p1', 'Jakub', { xp: 80 })], tv.history);
    const b = state([player('p1', 'Jakub', { xp: 90 })], tablet.history);
    expect(mergeBackup(a, b).profiles[0].xp).toBe(120);
  });
});

describe('údaje hráče', () => {
  it('jméno, dres a úroveň se berou z později upravené strany', () => {
    const local = player('p1', 'Kuba', { level: 2, team: 'sparta', updatedAt: 2000 });
    const incoming = player('p1', 'Jakub', { level: 4, team: 'slavia', updatedAt: 3000 });
    expect(mergeProfile(local, incoming)).toMatchObject({ name: 'Jakub', level: 4, team: 'slavia', updatedAt: 3000 });
    expect(mergeProfile(incoming, local)).toMatchObject({ name: 'Jakub', level: 4, team: 'slavia' });
  });

  it('bez času změny zůstávají údaje zařízení', () => {
    const local = player('p1', 'Kuba', { updatedAt: undefined });
    const incoming = player('p1', 'Jakub', { updatedAt: undefined });
    expect(mergeProfile(local, incoming).name).toBe('Kuba');
  });

  it('karty, rekordy a počitadla berou vyšší hodnotu', () => {
    const local = player('p1', 'Jakub', { cards: { messi: 2, pele: 1 }, records: { a: 12 }, matches: 3, matchWins: 1, challengeCount: 5, warmupDay: 20261110 });
    const incoming = player('p1', 'Jakub', { cards: { messi: 1, zidane: 1 }, records: { a: 9, b: 4 }, matches: 2, matchWins: 2, warmupCount: 7, warmupDay: 20261112 });
    expect(mergeProfile(local, incoming)).toMatchObject({
      cards: { messi: 2, pele: 1, zidane: 1 }, records: { a: 12, b: 4 }, matches: 3, matchWins: 2, challengeCount: 5, warmupCount: 7, warmupDay: 20261112,
    });
  });

  it('datum založení je to starší', () => {
    expect(mergeProfile(player('p1', 'J', { createdAt: 900 }), player('p1', 'J', { createdAt: 500 })).createdAt).toBe(500);
  });
});

describe('hráč založený zvlášť na každém zařízení', () => {
  const tv = state([player('tv1', 'Jakub', { xp: 30 })], [training('a', 'tv1')]);
  const tablet = state([player('tab1', ' jakub ', { xp: 40 })], [training('b', 'tab1', 40)]);

  it('spáruje se podle jména a tréninky se převedou na místního hráče', () => {
    const out = mergeBackup(tv, tablet);
    expect(out.profiles).toHaveLength(1);
    expect(out.profiles[0]).toMatchObject({ id: 'tv1', xp: 70, aliases: ['tab1'] });
    expect(out.history.every((e) => e.profileId === 'tv1')).toBe(true);
    expect(out.report.merged).toEqual(['Jakub']);
  });

  it('po přejmenování se další záloha spáruje podle zapamatovaného ID', () => {
    const first = mergeBackup(tv, tablet);
    const renamed = state([{ ...first.profiles[0], name: 'Kuba', updatedAt: 9000 }], first.history);
    const later = state([player('tab1', 'jakub', { xp: 80 })], [training('b', 'tab1', 40), training('c', 'tab1', 40)]);
    const out = mergeBackup(renamed, later);
    expect(out.profiles).toHaveLength(1);
    expect(out.profiles[0]).toMatchObject({ id: 'tv1', name: 'Kuba', xp: 110 });
    expect(out.history).toHaveLength(3);
  });

  it('dva místní hráči stejného jména: nehádá se, přidá se nový', () => {
    const two = state([player('x', 'Jakub'), player('y', 'Jakub')]);
    const out = mergeBackup(two, tablet);
    expect(out.profiles).toHaveLength(3);
    expect(out.report.added).toEqual([' jakub ']);
  });

  it('host se nespáruje se stálým hráčem stejného jména', () => {
    const out = mergeBackup(state([player('x', 'Host')]), state([player('g', 'Host', { isGuest: true })]));
    expect(out.profiles).toHaveLength(2);
  });

  it('dva hráči ze zálohy se nesloučí do jednoho místního', () => {
    const out = mergeBackup(state([player('x', 'Jakub')]), state([player('a', 'Jakub'), player('b', 'Jakub')]));
    expect(out.profiles).toHaveLength(2);
  });
});

describe('ostatní data', () => {
  it('nový hráč ze zálohy se přidá i se svými tréninky, místní zůstanou', () => {
    const out = mergeBackup(state([player('p1', 'Jakub')], [training('a', 'p1')]), state([player('p2', 'Ema', { xp: 30 })], [training('b', 'p2')]));
    expect(out.profiles.map((p) => p.name)).toEqual(['Jakub', 'Ema']);
    expect(out.history).toHaveLength(2);
    expect(out.report).toMatchObject({ added: ['Ema'], merged: [], trainings: 1 });
  });

  it('trénink hráče, který v záloze není, se zahodí', () => {
    const out = mergeBackup(state([player('p1', 'Jakub')]), state([], [training('x', 'smazany')]));
    expect(out.history).toEqual([]);
  });

  it('vlastní tréninky se doplní bez duplicit', () => {
    const w = (id) => ({ id, name: id, ids: ['sole-taps'] });
    const out = mergeBackup(state([], [], [w('a'), w('b')]), state([], [], [w('b'), w('c')]));
    expect(out.customWorkouts.map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect(out.report.workouts).toBe(1);
  });

  it('místní data se při slučování nemění (vrací se nový stav)', () => {
    const local = state([player('p1', 'Jakub', { xp: 10 })], [training('a', 'p1')]);
    const before = JSON.stringify(local);
    mergeBackup(local, state([player('p1', 'Jakub', { xp: 50 })], [training('b', 'p1')]));
    expect(JSON.stringify(local)).toBe(before);
  });
});

describe('soubor zálohy', () => {
  it('uložená záloha se načte zpět beze změny', () => {
    const s = state([player('p1', 'Jakub', { cards: { messi: 1 } })], [training('a', 'p1')], [{ id: 'w', name: 'Můj', ids: ['sole-taps'] }]);
    expect(roundTrip(s)).toEqual(s);
  });

  it('cizí nebo poškozený soubor odmítne srozumitelnou hláškou', () => {
    expect(() => parseBackup('není json')).toThrow('není záloha');
    expect(() => parseBackup('{"profiles":[],"history":[]}')).toThrow('není záloha');
    expect(() => parseBackup(JSON.stringify({ app: BACKUP_APP, format: 1, profiles: 'x', history: [] }))).toThrow('není záloha');
  });

  it('zálohu z novější verze odmítne', () => {
    expect(() => parseBackup(JSON.stringify({ app: BACKUP_APP, format: 99, profiles: [], history: [] }))).toThrow('novější verze');
  });

  it('vadné záznamy přeskočí, zbytek načte', () => {
    const out = parseBackup(JSON.stringify({ app: BACKUP_APP, format: 1, profiles: [player('p1', 'Jakub'), null, { name: 'bez ID' }], history: [training('a', 'p1'), { id: 'b' }] }));
    expect(out.profiles).toHaveLength(1);
    expect(out.history).toHaveLength(1);
  });

  it('záloha neobsahuje PIN', () => {
    expect(JSON.stringify(buildBackup(state([], [])))).not.toContain('pin');
  });

  it('název souboru nese datum', () => {
    expect(backupFileName(new Date(2026, 11, 3))).toBe('podlozka-zaloha-2026-12-03.json');
  });

  it('přehled po obnově je čitelný', () => {
    expect(describeReport({ merged: ['Jakub'], added: ['Ema'], trainings: 4, workouts: 0 })).toBe('sloučeno: Jakub · přidáno: Ema · nových tréninků: 4');
  });
});
