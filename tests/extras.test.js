import { describe, it, expect } from 'vitest';
import { CHALLENGES, challengeOf, dayNumber } from '../src/domain/extras.js';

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
