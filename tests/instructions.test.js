import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { isCore } from '../vite.pwa.js';
import { advancePreview, instructionKey } from '../src/domain/instructions.js';
import { footworkFor } from '../src/domain/footwork.js';
import { listMats, patternFor } from '../src/config/mats.js';
import drills from '../src/content/drills.json';
import phrases from '../src/content/phrases.json';

describe('Hlas v ukázce', () => {
  it('přiřadí všem krokům na všech podložkách přesný text a offline nahrávku', () => {
    const keys = new Set();
    for (const mat of listMats()) for (const d of drills) for (const hand of ['left', 'right']) {
      const pattern = patternFor(d, mat);
      if (!pattern) continue;
      const fw = footworkFor(d, mat, pattern, hand);
      if (!fw) keys.add(instructionKey(d, null, -1));
      else fw.steps.forEach((s, i) => {
        const key = instructionKey(d, fw, i + fw.steps.length);
        expect(phrases.fixed[key]).toBe(s.text);
        keys.add(key);
      });
    }
    for (const key of keys) {
      const file = 'audio/voice/trener/' + key + '.mp3';
      expect(isCore(file)).toBe(true);
      expect(fs.statSync('assets/' + file).size).toBeGreaterThan(1000);
    }
  });

  it('mluvený krok nepřeskočí hranici ani v dalším průchodu, po doznění pokračuje', () => {
    const fw = { beats: 2, steps: [{dur: 1}, {dur: 1}] };
    for (const t of [950, 1950, 2950, 3950]) {
      expect(advancePreview(t, 80, fw, 1000, 2000, true)).toBe(t);
      expect(advancePreview(t, 80, fw, 1000, 2000, false)).toBe(t + 80);
    }
    expect(advancePreview(0, 80, fw, 1000, 2000, true)).toBe(80);
    expect(advancePreview(950, 80, null, 1000, 2000, true)).toBe(1030);
  });
});
