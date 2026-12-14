// Service worker webové aplikace (PWA): aplikace běží i bez internetu.
// Tento soubor je šablona: při buildu do něj vite.pwa.js doplní seznam souborů a zapíše ho jako sw.js vedle index.html.
//
// Každý soubor buildu má revizi (otisk obsahu). V mezipaměti leží pod adresou „cesta?r=revize“, takže po vydání nové verze
// se znovu stáhnou jen změněné soubory a staré kopie se při aktivaci smažou.
//   CORE   = stáhne se hned při instalaci (kód, styly, písma, grafika rozhraní, efekty, hudba, pokyny ukázek)
//   ostatní = uloží se při prvním použití (fotky karet, loga klubů); zbývající hlasy Trenéra si stránka vyžádá na pozadí zprávou „warm“
// Nová verze se zapne až po zavření všech oken aplikace, aby se za běhu nemíchal starý a nový kód,
// nebo dřív na přání rodiče (Rodiče → Aktualizace, zpráva „skipWaiting“; stránka se hned načte znovu).
const FILES = /*__FILES__*/{};
const CORE = /*__CORE__*/[];
const VERSION = /*__VERSION__*/''; // verze aplikace, ze které tento service worker je (package.json)

const scope = new URL(self.registration.scope);
// Mezipaměť je společná pro celý server, proto má v názvu adresu aplikace: druhá kopie aplikace na stejném serveru
// (jiná složka) má vlastní a při úklidu starých revizí si je navzájem nesmažou.
const CACHE = `podlozka-soubory:${scope.pathname}`;
const has = (p) => Object.prototype.hasOwnProperty.call(FILES, p);
const keyOf = (p) => new URL(`${p}?r=${FILES[p]}`, scope).href;
const MATCH = { ignoreVary: true };

const pending = new Map(); // cesta -> právě běžící stahování (ať se stejný soubor netahá dvakrát)
/** Stáhne soubor ze sítě a uloží ho do mezipaměti; vrací odpověď. */
function store(p) {
  if (pending.has(p)) return pending.get(p).then((r) => r.clone());
  const job = (async () => {
    const res = await fetch(new URL(p, scope).href, { cache: 'no-cache' });
    if (res.status !== 200) throw new Error(`${p}: ${res.status}`);
    const cache = await caches.open(CACHE);
    await cache.put(keyOf(p), res.clone());
    return res;
  })();
  pending.set(p, job);
  job.then(() => pending.delete(p), () => pending.delete(p));
  return job.then((r) => r.clone());
}

/** Uloží soubory, které v mezipaměti ještě nejsou (nejvýš 6 stahování najednou). strict = chyba kteréhokoli souboru je chyba celku. */
async function fill(paths, strict) {
  const cache = await caches.open(CACHE);
  const queue = [...paths];
  const worker = async () => {
    while (queue.length) {
      const p = queue.shift();
      if (await cache.match(keyOf(p), MATCH)) continue;
      try { await store(p); } catch (e) { if (strict) throw e; }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
}

/** Část souboru pro požadavek s hlavičkou Range (přehrávače zvuku, hlavně v Safari, chtějí odpověď 206). */
async function partial(res, range) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (!m || (m[1] === '' && m[2] === '')) return res;
  const buf = await res.arrayBuffer();
  const size = buf.byteLength;
  let start; let end;
  if (m[1] === '') { start = Math.max(0, size - Number(m[2])); end = size - 1; } // posledních N bajtů
  else { start = Number(m[1]); end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1); }
  if (start >= size || start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': res.headers.get('Content-Type') || 'application/octet-stream',
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes',
    },
  });
}

async function serve(p, req) {
  const range = req.headers.get('range');
  try {
    const cache = await caches.open(CACHE);
    const res = (await cache.match(keyOf(p), MATCH)) || (await store(p));
    return range ? partial(res, range) : res;
  } catch (e) {
    return fetch(req); // soubor nejde uložit (např. chyba serveru): ať odpoví síť tak, jak umí
  }
}

self.addEventListener('install', (e) => e.waitUntil(fill(CORE, true)));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const valid = new Set(Object.keys(FILES).map(keyOf));
  const cache = await caches.open(CACHE);
  for (const req of await cache.keys()) if (!valid.has(req.url)) await cache.delete(req);
  await self.clients.claim(); // první instalace: stránka se dostane pod service worker hned, bez znovunačtení
})()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  let p;
  try { p = decodeURIComponent(url.pathname.slice(scope.pathname.length)); } catch (err) { return; }
  if (p === '') p = 'index.html'; // spuštění aplikace (i s ?demo)
  if (!has(p)) return;            // co není součástí buildu, jde normálně na síť
  e.respondWith(serve(p, req));
});

// stránka po načtení požádá o dotažení hlasů Trenéra: { type: 'warm', prefix: 'audio/voice/' }
self.addEventListener('message', (e) => {
  const d = e.data;
  // Rodiče → Aktualizace: dotaz čekající verze na její číslo a pokyn, ať se zapne hned (stránka se pak sama načte znovu)
  // odpověď nese i počet otevřených oken aplikace: je-li jich víc, stránka novou verzi nezapne (jinde může běžet trénink)
  if (d && d.type === 'version') {
    if (e.ports && e.ports[0]) e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => e.ports[0].postMessage({ version: VERSION, windows: list.length }), () => e.ports[0].postMessage({ version: VERSION, windows: 1 })));
    return;
  }
  if (d && d.type === 'skipWaiting') { self.skipWaiting(); return; }
  if (!d || d.type !== 'warm' || typeof d.prefix !== 'string' || !d.prefix) return;
  e.waitUntil(fill(Object.keys(FILES).filter((p) => p.startsWith(d.prefix)), false));
});
