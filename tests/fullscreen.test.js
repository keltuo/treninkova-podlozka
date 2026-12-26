import { describe, it, expect } from 'vitest';
import { canFullscreen, isFullscreen, toggleFullscreen } from '../src/core/fullscreen.js';

const fakeDoc = (enabled = true) => {
  const d = { fullscreenEnabled: enabled, fullscreenElement: null, documentElement: {} };
  d.documentElement.requestFullscreen = async () => { d.fullscreenElement = d.documentElement; };
  d.exitFullscreen = async () => { d.fullscreenElement = null; };
  return d;
};

describe('celá obrazovka v prohlížeči', () => {
  it('tlačítko se nabízí jen v prohlížeči, který to umí', () => {
    expect(canFullscreen({ doc: fakeDoc(), native: false, standalone: false })).toBe(true);
    expect(canFullscreen({ doc: fakeDoc(), native: true, standalone: false })).toBe(false);   // aplikace pro Android
    expect(canFullscreen({ doc: fakeDoc(), native: false, standalone: true })).toBe(false);   // nainstalovaná PWA
    expect(canFullscreen({ doc: fakeDoc(false), native: false, standalone: false })).toBe(false);
    expect(canFullscreen({ doc: { fullscreenEnabled: true, documentElement: {} }, native: false, standalone: false })).toBe(false); // iPhone
    expect(canFullscreen({ doc: null, native: false, standalone: false })).toBe(false);
  });
  it('přepíná tam a zpět a odmítnutí prohlížečem nespadne', async () => {
    const d = fakeDoc();
    expect(await toggleFullscreen(d)).toBe(true);
    expect(isFullscreen(d)).toBe(true);
    expect(await toggleFullscreen(d)).toBe(false);
    d.documentElement.requestFullscreen = async () => { throw new Error('ne'); };
    expect(await toggleFullscreen(d)).toBe(false);
  });
});
