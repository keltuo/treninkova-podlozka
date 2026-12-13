// Service worker (src/pwa/sw.js) spuštěný v napodobeném prostředí: mezipaměť v paměti a síť, která počítá požadavky.
import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import { renderSw, isCore } from '../vite.pwa.js';

const SCOPE = 'https://example.test/app/';
const FILES = {
  'index.html': 'aaa1', 'assets/index-abc.js': 'bbb2', 'img/art/bg_menu.webp': 'ccc3',
  'audio/voice/trener/zone_1.wav': 'ddd4', 'audio/voice/trener/zone_2.wav': 'eee5', 'img/cards/messi.jpg': 'fff6',
};
const BODY = (p) => `obsah:${p}`;
const template = fs.readFileSync('src/pwa/sw.js', 'utf8');

/** Spustí service worker; vrací ovládání událostí, obsah mezipaměti a záznam síťových požadavků. */
function boot(files = FILES, { missing = [], scope = SCOPE, caches: shared = null } = {}, store = new Map()) {
  const listeners = {};
  const net = [];
  if (shared) { if (!shared.stores) shared.stores = new Map(); }
  const cacheOf = (st) => ({
    match: async (key) => (st.has(key) ? st.get(key).clone() : undefined),
    put: async (key, res) => { st.set(key, res); },
    keys: async () => [...st.keys()].map((url) => ({ url })),
    delete: async (req) => st.delete(req.url),
  });
  // shared = společné úložiště celého serveru (podle názvu mezipaměti), jinak jedna mezipaměť jen pro tento test
  const open = async (name) => { if (!shared) return cacheOf(store); if (!shared.stores.has(name)) shared.stores.set(name, new Map()); return cacheOf(shared.stores.get(name)); };
  const fetchMock = async (input) => {
    const url = typeof input === 'string' ? input : input.url;
    const p = decodeURIComponent(new URL(url).pathname.slice(new URL(scope).pathname.length));
    net.push(p);
    if (missing.includes(p) || !(p in files)) return new Response('nenalezeno', { status: 404 });
    return new Response(BODY(p), { status: 200, headers: { 'Content-Type': p.endsWith('.wav') ? 'audio/wav' : 'text/plain' } });
  };
  const self = { registration: { scope }, clients: { claim: async () => {} }, addEventListener: (name, fn) => { listeners[name] = fn; } };
  new Function('self', 'caches', 'fetch', renderSw(template, files))(self, { open }, fetchMock);
  const lifecycle = async (name, data) => { let p; listeners[name]({ data, waitUntil: (x) => { p = x; } }); await p; };
  /** Požadavek stránky; vrací odpověď, nebo null, když ho service worker nechá projít na síť. */
  const request = async (url, init) => {
    let p = null;
    listeners.fetch({ request: new Request(new URL(url, scope), init), respondWith: (x) => { p = x; } });
    return p;
  };
  return { store, net, lifecycle, request, keys: () => [...store.keys()] };
}

describe('instalace', () => {
  it('uloží jen základ aplikace, ne hlasy a fotky karet', async () => {
    const sw = boot();
    await sw.lifecycle('install');
    expect(sw.net.sort()).toEqual(['assets/index-abc.js', 'img/art/bg_menu.webp', 'index.html']);
    expect(sw.keys()).toContain(`${SCOPE}index.html?r=aaa1`);
  });

  it('selže, když některý soubor základu chybí (prohlížeč ji později zkusí znovu)', async () => {
    const sw = boot(FILES, { missing: ['assets/index-abc.js'] });
    await expect(sw.lifecycle('install')).rejects.toThrow();
  });

  it('nestahuje znovu, co už v mezipaměti je', async () => {
    const first = boot(); await first.lifecycle('install');
    const second = boot(FILES, {}, first.store); await second.lifecycle('install');
    expect(second.net).toEqual([]);
  });
});

describe('požadavky stránky', () => {
  let sw;
  beforeEach(async () => { sw = boot(); await sw.lifecycle('install'); sw.net.length = 0; });

  it('uložený soubor vrátí bez sítě', async () => {
    const res = await sw.request('assets/index-abc.js');
    expect(await res.text()).toBe(BODY('assets/index-abc.js'));
    expect(sw.net).toEqual([]);
  });

  it('spuštění aplikace včetně ?demo dostane index.html', async () => {
    expect(await (await sw.request('')).text()).toBe(BODY('index.html'));
    expect(await (await sw.request('?demo')).text()).toBe(BODY('index.html'));
    expect(sw.net).toEqual([]);
  });

  it('fotku karty stáhne při prvním zobrazení a podruhé už ne', async () => {
    expect(await (await sw.request('img/cards/messi.jpg')).text()).toBe(BODY('img/cards/messi.jpg'));
    await sw.request('img/cards/messi.jpg');
    expect(sw.net).toEqual(['img/cards/messi.jpg']);
  });

  it('souběžné požadavky na stejný soubor znamenají jedno stažení', async () => {
    const all = await Promise.all([1, 2, 3].map(() => sw.request('img/cards/messi.jpg')));
    for (const r of all) expect(await r.text()).toBe(BODY('img/cards/messi.jpg'));
    expect(sw.net).toEqual(['img/cards/messi.jpg']);
  });

  it('nechá být, co mu nepatří: neznámý soubor, jiný server, zápis', async () => {
    expect(await sw.request('neznamy.txt')).toBeNull();
    expect(await sw.request('https://jinde.test/app/index.html')).toBeNull();
    expect(await sw.request('https://example.test/jina-aplikace/index.html')).toBeNull();
    expect(await sw.request('index.html', { method: 'POST' })).toBeNull();
  });

  it('když soubor na serveru chybí, vrátí odpověď serveru a nic neuloží', async () => {
    const broken = boot(FILES, { missing: ['img/cards/messi.jpg'] });
    const res = await broken.request('img/cards/messi.jpg');
    expect(res.status).toBe(404);
    expect(broken.keys()).toEqual([]);
  });
});

describe('část souboru (Range) pro přehrávání zvuku', () => {
  const file = 'audio/voice/trener/zone_1.wav';
  const body = BODY(file);
  let sw;
  beforeEach(() => { sw = boot(); });
  const range = (value) => sw.request(file, { headers: { Range: value } });

  it('vrátí 206 se správným úsekem', async () => {
    const res = await range('bytes=0-4');
    expect(res.status).toBe(206);
    expect(await res.text()).toBe(body.slice(0, 5));
    expect(res.headers.get('Content-Range')).toBe(`bytes 0-4/${body.length}`);
    expect(res.headers.get('Content-Length')).toBe('5');
    expect(res.headers.get('Content-Type')).toBe('audio/wav');
  });

  it('otevřený konec a posledních N bajtů', async () => {
    expect(await (await range('bytes=6-')).text()).toBe(body.slice(6));
    expect(await (await range('bytes=-3')).text()).toBe(body.slice(-3));
  });

  it('konec za koncem souboru se ořízne, začátek za koncem je 416', async () => {
    expect(await (await range('bytes=6-99999')).text()).toBe(body.slice(6));
    const res = await range('bytes=99999-');
    expect(res.status).toBe(416);
    expect(res.headers.get('Content-Range')).toBe(`bytes */${body.length}`);
  });

  it('soubor se i při dílčích požadavcích stáhne celý a jen jednou', async () => {
    await range('bytes=0-1'); await range('bytes=2-');
    expect(sw.net).toEqual([file]);
  });
});

describe('nová verze', () => {
  it('při aktivaci smaže staré revize a ponechá nezměněné soubory', async () => {
    const old = boot(); await old.lifecycle('install'); await old.request('img/cards/messi.jpg');
    const next = boot({ ...FILES, 'assets/index-abc.js': 'nova9' }, {}, old.store);
    await next.lifecycle('install');
    expect(next.net).toEqual(['assets/index-abc.js']); // stáhl se jen změněný soubor
    expect(next.keys()).toContain(`${SCOPE}assets/index-abc.js?r=bbb2`); // stará verze zatím slouží otevřeným oknům
    await next.lifecycle('activate');
    expect(next.keys().sort()).toEqual([
      `${SCOPE}assets/index-abc.js?r=nova9`, `${SCOPE}img/art/bg_menu.webp?r=ccc3`, `${SCOPE}img/cards/messi.jpg?r=fff6`, `${SCOPE}index.html?r=aaa1`,
    ]);
  });
});

describe('dvě kopie aplikace na jednom serveru', () => {
  it('úklid jedné kopie nesmaže soubory druhé', async () => {
    const shared = {};
    const a = boot(FILES, { scope: 'https://example.test/a/', caches: shared });
    await a.lifecycle('install'); await a.lifecycle('activate');
    const b = boot({ ...FILES, 'assets/index-abc.js': 'jina7' }, { scope: 'https://example.test/b/', caches: shared });
    await b.lifecycle('install'); await b.lifecycle('activate');
    a.net.length = 0;
    expect(await (await a.request('')).text()).toBe(BODY('index.html')); // kopie A dál startuje bez sítě
    expect(a.net).toEqual([]);
    expect(shared.stores.size).toBe(2);
  });
});

describe('dotažení hlasů na pozadí', () => {
  it('uloží všechny soubory s danou předponou', async () => {
    const sw = boot();
    await sw.lifecycle('message', { type: 'warm', prefix: 'audio/voice/' });
    expect(sw.net.sort()).toEqual(['audio/voice/trener/zone_1.wav', 'audio/voice/trener/zone_2.wav']);
  });

  it('chybějící nahrávka ostatní nezastaví', async () => {
    const sw = boot(FILES, { missing: ['audio/voice/trener/zone_1.wav'] });
    await sw.lifecycle('message', { type: 'warm', prefix: 'audio/voice/' });
    expect(sw.keys()).toEqual([`${SCOPE}audio/voice/trener/zone_2.wav?r=eee5`]);
  });

  it('jiné zprávy ignoruje', async () => {
    const sw = boot();
    await sw.lifecycle('message', { type: 'warm' });
    await sw.lifecycle('message', { type: 'neco', prefix: 'audio/' });
    await sw.lifecycle('message', null);
    expect(sw.net).toEqual([]);
  });
});

describe('rozdělení souborů buildu', () => {
  it('základ: kód, písma woff2, grafika rozhraní, efekty, hudba, ikony', () => {
    for (const p of ['index.html', 'app.webmanifest', 'assets/index-abc.js', 'assets/inter-latin-500.woff2', 'img/art/bg_menu.webp', 'icons/icon-192.png', 'audio/sfx/click.wav', 'audio/music/bg_main.wav']) expect(isCore(p), p).toBe(true);
  });

  it('až při použití: hlasy, fotky karet, loga klubů, starší formát písem', () => {
    for (const p of ['audio/voice/trener/zone_1.wav', 'img/cards/messi.jpg', 'img/teams/ajax.png', 'assets/inter-latin-500.woff']) expect(isCore(p), p).toBe(false);
  });

  it('šablona bez značek je chyba, ne tichý prázdný service worker', () => {
    expect(() => renderSw('const FILES = {};', FILES)).toThrow();
  });
});
