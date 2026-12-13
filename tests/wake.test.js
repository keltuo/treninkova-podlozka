// Držení rozsvíceného displeje v prohlížeči (Screen Wake Lock). Zámek, který by nikdo neuvolnil, by vybíjel zařízení.
import { describe, it, expect, beforeEach, vi } from 'vitest';

/** Falešné navigator.wakeLock: žádosti se vyřizují ručně, aby šel nasimulovat souběh. */
function fakeWakeLock() {
  const requests = [];
  const held = new Set();
  return {
    held,
    requests,
    api: { request: () => new Promise((resolve, reject) => requests.push({ resolve, reject })) },
    grant(i) {
      const listeners = [];
      const sentinel = {
        addEventListener: (_, fn) => listeners.push(fn),
        release: async () => { if (held.delete(sentinel)) listeners.forEach((fn) => fn()); },
      };
      held.add(sentinel);
      requests[i].resolve(sentinel);
      return sentinel;
    },
  };
}
const flush = () => new Promise((r) => setTimeout(r, 0));

let wl; let doc; let setAwake;
beforeEach(async () => {
  vi.resetModules();
  wl = fakeWakeLock();
  const listeners = {};
  doc = { visibilityState: 'visible', addEventListener: (name, fn) => { listeners[name] = fn; }, fire: (name) => listeners[name] && listeners[name]() };
  vi.stubGlobal('navigator', { wakeLock: wl.api });
  vi.stubGlobal('document', doc);
  ({ setAwake } = await import('../src/core/wake.js'));
});

describe('zámek displeje', () => {
  it('zapne se a po vypnutí se uvolní', async () => {
    setAwake(true);
    wl.grant(0); await flush();
    expect(wl.held.size).toBe(1);
    setAwake(false); await flush();
    expect(wl.held.size).toBe(0);
  });

  it('opakované zapnutí nežádá o druhý zámek', async () => {
    setAwake(true); setAwake(true);
    wl.grant(0); await flush();
    setAwake(true); await flush();
    expect(wl.requests).toHaveLength(1);
  });

  it('vypnutí před vyřízením žádosti zámek hned zase uvolní', async () => {
    setAwake(true);
    setAwake(false);
    wl.grant(0); await flush();
    expect(wl.held.size).toBe(0);
  });

  it('souběh zapnout, vypnout, zapnout nenechá po vypnutí žádný zámek', async () => {
    setAwake(true);
    setAwake(false);
    setAwake(true);
    wl.requests.forEach((_, i) => wl.grant(i)); await flush();
    expect(wl.held.size).toBe(1);
    setAwake(false); await flush();
    expect(wl.held.size).toBe(0);
  });

  it('po návratu na skrytou stránku si zámek vezme znovu', async () => {
    setAwake(true);
    const first = wl.grant(0); await flush();
    doc.visibilityState = 'hidden'; await first.release(); // prohlížeč zámek při skrytí uvolní sám
    expect(wl.held.size).toBe(0);
    doc.visibilityState = 'visible'; doc.fire('visibilitychange');
    wl.grant(1); await flush();
    expect(wl.held.size).toBe(1);
  });

  it('když prohlížeč zámek odmítne, další zapnutí to zkusí znovu', async () => {
    setAwake(true);
    wl.requests[0].reject(new Error('NotAllowedError')); await flush();
    setAwake(false); setAwake(true);
    wl.grant(1); await flush();
    expect(wl.held.size).toBe(1);
  });

  it('na skryté stránce se o zámek nežádá', async () => {
    doc.visibilityState = 'hidden';
    setAwake(true); await flush();
    expect(wl.requests).toHaveLength(0);
  });
});
