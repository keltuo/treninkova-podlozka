import { describe, it, expect } from 'vitest';
import { xpForLevel, levelInfo, stars, rankOf, RANKS, MAX_LEVEL } from '../src/domain/xp.js';

describe('XP a úrovně', () => {
  it('prahy úrovní: 0, 40, 120, 240, 400', () => {
    expect([1, 2, 3, 4, 5].map(xpForLevel)).toEqual([0, 40, 120, 240, 400]);
  });

  it('úroveň se mění přesně na prahu', () => {
    expect(levelInfo(39).level).toBe(1);
    expect(levelInfo(40).level).toBe(2);
    expect(levelInfo(80)).toMatchObject({ level: 2, base: 40, next: 120, progress: 0.5, maxed: false });
  });

  it('nejvyšší úroveň se nepřekročí', () => {
    expect(levelInfo(1e9)).toMatchObject({ level: MAX_LEVEL, progress: 1, maxed: true });
  });

  it('každá úroveň má svou hodnost', () => {
    expect(RANKS).toHaveLength(MAX_LEVEL);
    expect(rankOf(1)).toBe(RANKS[0]);
    expect(rankOf(99)).toBe(RANKS[RANKS.length - 1]);
  });

  it('hvězdy: vše = 3, aspoň 60 % = 2, jinak 1', () => {
    expect(stars(5, 5)).toBe(3);
    expect(stars(3, 5)).toBe(2);
    expect(stars(2, 5)).toBe(1);
  });
});
