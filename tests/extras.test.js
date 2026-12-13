import { describe, it, expect } from 'vitest';
import { CHALLENGES, challengeOf, dayNumber, challengeSeconds, challengeTimerAt, clock, TIMER_PREP_SEC } from '../src/domain/extras.js';

const day = (y, m, d, h = 12) => new Date(y, m - 1, d, h).getTime();

describe('výzva dne', () => {
  it('během jednoho dne se nemění', () => {
    expect(challengeOf(day(2026, 12, 13, 0))).toBe(challengeOf(day(2026, 12, 13, 23)));
  });

  it('střídá se popořadě i přes konec měsíce a roku', () => {
    for (const [y, m, d] of [[2026, 12, 25], [2027, 1, 25], [2027, 2, 22], [2028, 2, 24]]) {
      const seq = Array.from({ length: CHALLENGES.length }, (_, i) => challengeOf(new Date(y, m - 1, d + i, 12).getTime()));
      expect(new Set(seq).size).toBe(CHALLENGES.length); // v deseti po sobě jdoucích dnech se žádná neopakuje
    }
  });

  it('dva dny po sobě nikdy nejsou stejné, ani 31. a 1.', () => {
    expect(challengeOf(day(2026, 12, 31))).not.toBe(challengeOf(day(2027, 1, 1)));
    expect(challengeOf(day(2027, 1, 31))).not.toBe(challengeOf(day(2027, 2, 1)));
  });

  it('dayNumber roste po jedné i přes změnu času', () => {
    expect(dayNumber(day(2027, 3, 29)) - dayNumber(day(2027, 3, 28))).toBe(1);
    expect(dayNumber(day(2026, 10, 26)) - dayNumber(day(2026, 10, 25))).toBe(1);
    expect(dayNumber(day(2027, 1, 1)) - dayNumber(day(2026, 12, 31))).toBe(1);
  });
});

describe('časovač výzvy', () => {
  it('délku pozná jen u výzev na čas', () => {
    expect(challengeSeconds('Udrž míč pod kontrolou 30 sekund bez zastavení')).toBe(30);
    expect(challengeSeconds('Vydrž 5 sekund na jedné noze')).toBe(5);
    expect(challengeSeconds('Udělej 10 přeskoků míče na každou nohu')).toBe(0);
    expect(challengeSeconds('')).toBe(0);
    expect(challengeSeconds(undefined)).toBe(0);
  });

  it('aspoň jedna výzva v nabídce je na čas a žádná nemá nesmyslnou délku', () => {
    const secs = CHALLENGES.map(challengeSeconds);
    expect(secs.some((s) => s > 0)).toBe(true);
    expect(secs.every((s) => s === 0 || (s >= 5 && s <= 300))).toBe(true);
  });

  it('nejdřív 5 sekund přípravy: Připravit 5–3, Pozor 2–1', () => {
    expect(TIMER_PREP_SEC).toBe(5);
    expect(challengeTimerAt(0, 30)).toEqual({ phase: 'prep', count: 5, text: 'Připravit' });
    expect(challengeTimerAt(2999, 30)).toEqual({ phase: 'prep', count: 3, text: 'Připravit' });
    expect(challengeTimerAt(3000, 30)).toEqual({ phase: 'prep', count: 2, text: 'Pozor' });
    expect(challengeTimerAt(4999, 30)).toEqual({ phase: 'prep', count: 1, text: 'Pozor' });
  });

  it('na Start! se začne měřit celá doba výzvy (5 s přípravy + 30 s cvičení)', () => {
    expect(challengeTimerAt(5000, 30)).toEqual({ phase: 'run', count: 30, text: 'Start!' });
    expect(challengeTimerAt(6000, 30)).toEqual({ phase: 'run', count: 29, text: 'Běží čas' });
    expect(challengeTimerAt(34999, 30)).toEqual({ phase: 'run', count: 1, text: 'Běží čas' });
    expect(challengeTimerAt(35000, 30).phase).toBe('done');
    expect(challengeTimerAt(99999, 30)).toEqual({ phase: 'done', count: 0, text: 'Hotovo!' });
  });

  it('čas se zobrazuje jako minuty a sekundy', () => {
    expect(clock(30)).toBe('00:30');
    expect(clock(5)).toBe('00:05');
    expect(clock(90)).toBe('01:30');
    expect(clock(0)).toBe('00:00');
  });
});

describe('vypínač hudby v pauze', () => {
  it('vypnutí si pamatuje hlasitost a zapnutí ji vrátí', async () => {
    const { musicTogglePatch } = await import('../src/storage/index.js');
    const off = musicTogglePatch({ volMusic: 0.7 });
    expect(off).toEqual({ volMusic: 0, volMusicPrev: 0.7 });
    expect(musicTogglePatch({ volMusic: 0, ...off })).toEqual({ volMusic: 0.7 });
  });

  it('hudba ztlumená posuvníkem se zapne na výchozí hlasitost', async () => {
    const { musicTogglePatch, settings } = await import('../src/storage/index.js');
    expect(musicTogglePatch({ volMusic: 0 })).toEqual({ volMusic: settings.defaults.volMusic });
    expect(musicTogglePatch({ volMusic: 0, volMusicPrev: 0 })).toEqual({ volMusic: settings.defaults.volMusic });
    expect(settings.defaults.volMusic).toBeGreaterThan(0);
  });

  it('nesmyslně vysoká zapamatovaná hlasitost se ořízne', async () => {
    const { musicTogglePatch } = await import('../src/storage/index.js');
    expect(musicTogglePatch({ volMusic: 0, volMusicPrev: 5 })).toEqual({ volMusic: 1 });
  });
});
