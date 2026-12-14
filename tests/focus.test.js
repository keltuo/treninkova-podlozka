// Ovladač na obrazovce Domů: přednostní směry kolem karty „Tento týden“.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { preferNext } from '../src/core/focusPrefer.js';

describe('přednostní směry', () => {
  const start = { n: 'Trénink' }; const wk = { n: 'Tento týden' }; const ch = { n: 'Výzva dne' }; const karty = { n: 'Karty' };
  const rules = [[start, 'ArrowDown', wk], [wk, 'ArrowUp', start], [wk, 'ArrowRight', ch], [ch, 'ArrowLeft', wk], [ch, 'ArrowUp', start]];
  const all = [start, wk, ch, karty];
  it('Trénink ↓ týden, týden ↑ Trénink, týden → Výzva dne, Výzva dne ← týden', () => {
    expect(preferNext(rules, start, 'ArrowDown', all)).toBe(wk);
    expect(preferNext(rules, wk, 'ArrowUp', all)).toBe(start);
    expect(preferNext(rules, wk, 'ArrowRight', all)).toBe(ch);
    expect(preferNext(rules, ch, 'ArrowLeft', all)).toBe(wk);
    expect(preferNext(rules, ch, 'ArrowUp', all)).toBe(start);
  });
  it('ostatní směry a prvky nechává obecnému hledání (dolní řada zůstává dostupná)', () => {
    for (const k of ['ArrowDown', 'ArrowLeft']) expect(preferNext(rules, wk, k, all)).toBeNull();
    for (const k of ['ArrowDown', 'ArrowRight']) expect(preferNext(rules, ch, k, all)).toBeNull();
    for (const k of ['ArrowUp', 'ArrowLeft', 'ArrowRight', 'Enter']) expect(preferNext(rules, start, k, all)).toBeNull();
    for (const k of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) expect(preferNext(rules, karty, k, all)).toBeNull();
  });
  it('cíl, na který fokus teď nesmí (skrytý, pod modálem), se nepoužije', () => {
    expect(preferNext(rules, start, 'ArrowDown', [start, ch, karty])).toBeNull();
    expect(preferNext(rules, wk, 'ArrowRight', [])).toBeNull();
    expect(preferNext([[start, 'ArrowDown', start]], start, 'ArrowDown', all)).toBeNull();
  });
  it('Domů je má zapojené před obecným hledáním a jen pro těchto pět směrů', () => {
    const home = fs.readFileSync('src/screens/home.js', 'utf8');
    expect(home).toContain("const prefer = [[start, 'ArrowDown', wk], [wk, 'ArrowUp', start], [wk, 'ArrowRight', ch], [ch, 'ArrowLeft', wk], [ch, 'ArrowUp', start]];");
    expect(home).toContain('preferNext(prefer, document.activeElement, e.key, candidates())');
    // obecné váhy zůstaly
    expect(fs.readFileSync('src/core/focus.js', 'utf8')).toContain('const score = main + cross * 2.2;');
  });
});
