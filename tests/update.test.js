// Aktualizace aplikace: pravidla (src/domain/update.js), kontrola se sítí nahrazenou místními daty (src/core/update.js),
// QR kód pro televizi a text vydání z CI. Nic z toho nesahá na skutečnou síť.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'node:fs';

const mem = new Map();
vi.mock('../src/storage/index.js', () => ({
  storage: { get: async (s, id) => mem.get(`${s}/${id}`), put: async (s, o) => { mem.set(`${s}/${o.id}`, o); } },
  settings: { load: async () => ({ updateCheck: true, ...(mem.get('settings/main') || {}) }), save: async (p) => { mem.set('settings/main', { ...(mem.get('settings/main') || {}), ...p, id: 'main' }); } },
}));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false }, registerPlugin: () => ({}) }));
vi.mock('../src/core/version.js', () => ({ APP_VERSION: '1.5.0' }));

const { parseVersion, compareVersions, versionCodeOf, parseManifest, briefNotes, releaseInfo, apkOffer, APK_REASONS, dueForCheck, updateView, snoozeFor, CHECK_MS, SNOOZE_MS, APK_NAME } = await import('../src/domain/update.js');
const { checkForUpdate, checkOnStart, updateStatus, updateDot, snooze, loadState, REPO, RELEASES_API } = await import('../src/core/update.js');
const { qrMatrix, qrSvg, rsEncode } = await import('../src/ui/qr.js');
const { releaseBody, changelogSection, verifyApk, signerFromCerts } = await import('../scripts/release-notes.mjs');

const SIGNER = 'ab'.repeat(32);
const manifest = (over = {}) => `<!-- update: ${JSON.stringify({ version: '1.6.0', versionCode: 10600, applicationId: 'cz.kufi.fotbal', variant: 'release', signer: SIGNER, ...over })} -->`;
/** Odpověď GitHub API releases/latest (místní data). */
const gh = (tag = 'v1.6.0', over = {}) => ({
  tag_name: tag, draft: false, prerelease: false, html_url: `https://github.com/${REPO}/releases/tag/${tag}`, published_at: '2026-12-20T10:00:00Z',
  body: `### Přidáno\n- Nový režim zápasu.\n- **Oprava** [nákresu](https://example.test/x).\n\n**Full Changelog**: https://github.com/${REPO}/compare/v1.5.0...${tag}\n\n${manifest({ version: tag.slice(1), versionCode: versionCodeOf(tag) })}`,
  assets: [{ name: APK_NAME, state: 'uploaded', browser_download_url: `https://github.com/${REPO}/releases/download/${tag}/${APK_NAME}` }],
  ...over,
});
const net = (json, status = 200) => { const calls = []; const f = async (url, opts) => { calls.push({ url, opts }); return { ok: status >= 200 && status < 300, status, json: async () => json }; }; f.calls = calls; return f; };
const installed = (over = {}) => ({ appId: 'cz.kufi.fotbal', versionCode: 10500, signer: SIGNER, debuggable: false, tv: false, ...over });

beforeEach(() => mem.clear());

describe('verze', () => {
  it('stabilní verze má tvar X.Y.Z, volitelně s „v“; ostatní se neberou', () => {
    expect(parseVersion('v1.5.0')).toEqual([1, 5, 0]);
    expect(parseVersion('1.10.3')).toEqual([1, 10, 3]);
    for (const bad of ['1.5', '1.5.0-beta', 'v1.5.0-rc1', 'latest', '', null, '1.5.0.1']) expect(parseVersion(bad)).toBeNull();
  });
  it('porovnání je číselné, ne textové', () => {
    expect(compareVersions('1.10.0', '1.9.9')).toBe(1);
    expect(compareVersions('1.5.0', 'v1.5.0')).toBe(0);
    expect(compareVersions('1.4.9', '1.5.0')).toBe(-1);
    expect(compareVersions('nesmysl', '1.0.0')).toBe(-1);
    expect(versionCodeOf('1.5.0')).toBe(10500);
  });
  it('číslo verze počítá stejně jako Android (build.gradle)', () => {
    expect(fs.readFileSync('android/app/build.gradle', 'utf8')).toContain('appVersionParts[0] * 10000 + appVersionParts[1] * 100 + appVersionParts[2]');
  });
});

describe('vydání z GitHubu', () => {
  it('z běžného vydání vybere verzi, novinky, odkaz na APK a údaje o podpisu', () => {
    const r = releaseInfo(gh(), REPO);
    expect(r.version).toBe('1.6.0');
    expect(r.apkUrl).toBe(`https://github.com/${REPO}/releases/download/v1.6.0/${APK_NAME}`);
    expect(r.notes).toEqual(['Nový režim zápasu.', 'Oprava nákresu.']);
    expect(r.manifest).toEqual({ version: '1.6.0', versionCode: 10600, applicationId: 'cz.kufi.fotbal', variant: 'release', signer: SIGNER });
  });
  it('koncept, testovací vydání a značku mimo vX.Y.Z odmítne', () => {
    expect(releaseInfo(gh('v1.6.0', { draft: true }), REPO)).toBeNull();
    expect(releaseInfo(gh('v1.6.0', { prerelease: true }), REPO)).toBeNull();
    expect(releaseInfo(gh('v1.6.0-beta'), REPO)).toBeNull();
    expect(releaseInfo(gh('1.6.0'), REPO)).toBeNull();
    expect(releaseInfo(null, REPO)).toBeNull();
  });
  it('APK bere jen pod přesným názvem z oficiálního repozitáře; ladicí nebo cizí soubor nenabídne', () => {
    const other = (asset) => releaseInfo(gh('v1.6.0', { assets: [asset] }), REPO).apkUrl;
    expect(other({ name: 'treninkova-podlozka-debug.apk', browser_download_url: `https://github.com/${REPO}/releases/download/v1.6.0/treninkova-podlozka-debug.apk` })).toBeNull();
    expect(other({ name: APK_NAME, browser_download_url: `https://evil.test/${APK_NAME}` })).toBeNull();
    expect(other({ name: APK_NAME, browser_download_url: `https://github.com/jiny/repo/releases/download/v1.6.0/${APK_NAME}` })).toBeNull();
    expect(other({ name: APK_NAME, state: 'new', browser_download_url: `https://github.com/${REPO}/releases/download/v1.6.0/${APK_NAME}` })).toBeNull();
    expect(releaseInfo(gh('v1.6.0', { assets: [] }), REPO).apkUrl).toBeNull();
  });
  it('novinky: jen odrážky, bez odkazů, strojových řádků a „Full Changelog“; dlouhé zkrátí', () => {
    expect(briefNotes('## Nadpis\ntext\n- a\n* b\n- **Full Changelog**: https://x/compare/a...b\n<!-- update: {} -->')).toEqual(['a', 'b']);
    expect(briefNotes(Array.from({ length: 9 }, (_, i) => `- řádek ${i}`).join('\n'))).toHaveLength(5);
    const long = briefNotes(`- ${'slovo '.repeat(80)}`)[0];
    expect(long.length).toBeLessThanOrEqual(160);
    expect(long.endsWith('…')).toBe(true);
    expect(briefNotes('')).toEqual([]);
  });
  it('strojový řádek: poškozený nebo chybějící dá null, otisk se normalizuje', () => {
    expect(parseManifest('nic')).toBeNull();
    expect(parseManifest('<!-- update: {rozbité} -->')).toBeNull();
    expect(parseManifest(manifest({ signer: 'AB:'.repeat(32) })).signer).toBe(SIGNER);
    expect(parseManifest(manifest({ signer: 'krátký' })).signer).toBe('');
  });
});

describe('smí se APK nabídnout přes nainstalovanou aplikaci', () => {
  const rel = () => releaseInfo(gh(), REPO);
  it('stejný balíček, stejný podpis, vyšší verze: ano', () => {
    expect(apkOffer(rel(), installed())).toEqual({ ok: true });
    expect(apkOffer(rel(), installed({ versionCode: 10200 }))).toEqual({ ok: true }); // starší instalace se stejným klíčem
  });
  it('každý důvod k odmítnutí má vysvětlení a žádné neradí odinstalovat', () => {
    const cases = [
      [releaseInfo(gh('v1.6.0', { assets: [] }), REPO), installed(), 'no-apk'],
      [releaseInfo(gh('v1.6.0', { body: '- bez řádku' }), REPO), installed(), 'no-manifest'],
      [releaseInfo(gh('v1.6.0', { body: manifest({ version: '1.5.9' }) }), REPO), installed(), 'no-manifest'],
      [releaseInfo(gh('v1.6.0', { body: manifest({ variant: 'debug' }) }), REPO), installed(), 'debug-release'],
      [rel(), null, 'unknown-install'],
      [rel(), installed({ signer: '' }), 'unknown-install'],
      [rel(), installed({ debuggable: true }), 'debug-install'],
      [rel(), installed({ appId: 'cz.jina.aplikace' }), 'other-app'],
      [rel(), installed({ signer: 'cd'.repeat(32) }), 'other-signer'],
      [rel(), installed({ versionCode: 10600 }), 'not-newer'],
      [rel(), installed({ versionCode: 10700 }), 'not-newer'],
    ];
    for (const [r, inst, reason] of cases) expect(apkOffer(r, inst)).toEqual({ ok: false, reason });
    for (const [, , reason] of cases) expect(APK_REASONS[reason].length).toBeGreaterThan(20);
    for (const t of Object.values(APK_REASONS)) expect(t).not.toMatch(/odinstalujte|odinstalovat a/i);
    expect(APK_REASONS['other-signer']).toContain('neodinstalovávejte');
  });
});

describe('kontrola a stav', () => {
  const T0 = Date.UTC(2026, 11, 20, 12);
  it('novější vydání se uloží a rozsvítí tečku; dotaz nenese žádné údaje', async () => {
    const f = net(gh());
    const r = await checkForUpdate({ fetchImpl: f, now: T0 });
    expect(r.ok).toBe(true);
    expect(f.calls).toHaveLength(1);
    expect(f.calls[0].url).toBe(RELEASES_API);
    expect(f.calls[0].url).toBe(`https://api.github.com/repos/${REPO}/releases/latest`);
    expect(f.calls[0].opts).toMatchObject({ method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
    expect(Object.keys(f.calls[0].opts.headers)).toEqual(['Accept']);
    expect(f.calls[0].opts.body).toBeUndefined();
    const st = await updateStatus(T0);
    expect(st).toMatchObject({ kind: 'file', current: '1.5.0', available: true, dot: true });
    expect(st.release.version).toBe('1.6.0');
    expect(await updateDot()).toBe(true);
  });
  it('stejná a starší verze se nenabízí', async () => {
    for (const tag of ['v1.5.0', 'v1.4.0', 'v0.9.9']) {
      await checkForUpdate({ fetchImpl: net(gh(tag)), now: T0 });
      expect(await updateStatus(T0)).toMatchObject({ available: false, dot: false, release: null, checkedAt: T0 });
    }
  });
  it('testovací vydání ani repozitář bez vydání nic nenabídnou', async () => {
    await checkForUpdate({ fetchImpl: net(gh('v1.6.0', { prerelease: true })), now: T0 });
    expect((await updateStatus(T0)).available).toBe(false);
    const r = await checkForUpdate({ fetchImpl: net({}, 404), now: T0 });
    expect(r.ok).toBe(true);
    expect((await updateStatus(T0)).available).toBe(false);
  });
  it('chyba sítě nic neshodí a dřívější nález nechá být', async () => {
    await checkForUpdate({ fetchImpl: net(gh()), now: T0 });
    const boom = async () => { throw new TypeError('Failed to fetch'); };
    const r = await checkForUpdate({ fetchImpl: boom, now: T0 + 1000 });
    expect(r.ok).toBe(false);
    const st = await updateStatus(T0 + 1000);
    expect(st).toMatchObject({ available: true, error: 'network', checkedAt: T0 });
    expect((await checkForUpdate({ fetchImpl: net({}, 500), now: T0 })).ok).toBe(false);
    expect((await checkForUpdate({ fetchImpl: null, now: T0 })).ok).toBe(false);
    expect((await checkForUpdate({ fetchImpl: async () => ({ ok: true, status: 200, json: async () => { throw new Error('není JSON'); } }), now: T0 })).ok).toBe(false);
  });
  it('automatická kontrola nejvýše jednou za 24 hodin, vypnutá vůbec, offline vůbec', async () => {
    expect(dueForCheck(0, T0)).toBe(true);
    expect(dueForCheck(T0, T0 + CHECK_MS - 1)).toBe(false);
    expect(dueForCheck(T0, T0 + CHECK_MS)).toBe(true);
    expect(dueForCheck(T0 + 5000, T0)).toBe(true); // hodiny zařízení se vrátily zpět
    const calls = [];
    vi.stubGlobal('fetch', async (...a) => { calls.push(a); return { ok: true, status: 200, json: async () => gh() }; });
    vi.stubGlobal('navigator', { onLine: true });
    await checkOnStart(T0); expect(calls).toHaveLength(1);
    await checkOnStart(T0 + 60000); expect(calls).toHaveLength(1);
    await checkOnStart(T0 + CHECK_MS + 1); expect(calls).toHaveLength(2);
    mem.set('settings/main', { id: 'main', updateCheck: false });
    await checkOnStart(T0 + 3 * CHECK_MS); expect(calls).toHaveLength(2);
    mem.set('settings/main', { id: 'main', updateCheck: true });
    vi.stubGlobal('navigator', { onLine: false });
    await checkOnStart(T0 + 3 * CHECK_MS); expect(calls).toHaveLength(2);
    vi.stubGlobal('navigator', { onLine: true });
    let fails = 0;
    vi.stubGlobal('fetch', async () => { fails++; throw new Error('síť'); });
    await expect(checkOnStart(T0 + 5 * CHECK_MS)).resolves.toBeUndefined(); // start aplikace nesmí spadnout
    expect(fails).toBe(1);
    // neúspěšný pokus se taky počítá do limitu: další starty během 24 hodin se neptají znovu
    for (const dt of [1000, 3600000, CHECK_MS - 1]) await checkOnStart(T0 + 5 * CHECK_MS + dt);
    expect(fails).toBe(1);
    await checkOnStart(T0 + 6 * CHECK_MS + 1); expect(fails).toBe(2);
    // čas poslední úspěšné kontroly se neúspěchem nepřepíše; ruční kontrola jde kdykoli
    const st = await loadState();
    expect(st.checkedAt).toBe(T0 + CHECK_MS + 1);
    expect(st.triedAt).toBe(T0 + 6 * CHECK_MS + 1);
    expect((await checkForUpdate({ fetchImpl: net(gh()), now: T0 + 6 * CHECK_MS + 5 })).ok).toBe(true);
    vi.unstubAllGlobals();
  });
  it('„Připomenout později“ schová tečku na tři dny jen pro tu verzi; novější se ohlásí hned', async () => {
    await checkForUpdate({ fetchImpl: net(gh()), now: T0 });
    await snooze('1.6.0', T0);
    expect(await updateStatus(T0 + 1000)).toMatchObject({ available: true, dot: false, snoozed: true });
    expect(await updateStatus(T0 + SNOOZE_MS + 1)).toMatchObject({ available: true, dot: true, snoozed: false });
    await snooze('1.6.0', T0);
    await checkForUpdate({ fetchImpl: net(gh('v1.7.0')), now: T0 + 2000 });
    expect(await updateStatus(T0 + 3000)).toMatchObject({ dot: true, snoozed: false });
    expect(snoozeFor('1.6.0', T0)).toEqual({ version: '1.6.0', until: T0 + SNOOZE_MS });
    expect(updateView({ release: { version: '1.6.0' }, snooze: { version: '1.6.0', until: T0 + 10 * SNOOZE_MS } }, '1.5.0', T0).dot).toBe(true); // nesmyslně dlouhý odklad neplatí
  });
  it('stav kontroly leží mimo nastavení a zálohu; hráčů, historie ani nastavení se nedotkne', async () => {
    mem.set('settings/main', { id: 'main', matId: 'color-dots', customWorkouts: [{ id: 'w1' }] });
    mem.set('profiles/p1', { id: 'p1', name: 'Test', xp: 120, cards: { a: 1 }, records: { 'sole-taps': 9 } });
    const before = JSON.stringify([mem.get('settings/main'), mem.get('profiles/p1')]);
    await checkForUpdate({ fetchImpl: net(gh()), now: T0 });
    await snooze('1.6.0', T0);
    expect(JSON.stringify([mem.get('settings/main'), mem.get('profiles/p1')])).toBe(before);
    expect((await loadState()).id).toBe('update');
    expect([...mem.keys()].sort()).toEqual(['profiles/p1', 'settings/main', 'settings/update']);
    const backup = fs.readFileSync('src/domain/backup.js', 'utf8');
    expect(backup).not.toMatch(/storage\.list\('settings'\)|settings\/update|'update'/); // záloha bere z nastavení jen vlastní tréninky
    expect(backup).toContain("(await settings.load()).customWorkouts");
  });
});

describe('zapojení', () => {
  const read = (p) => fs.readFileSync(p, 'utf8');
  it('kontrola běží až po startu na pozadí a u výběru hráčů je jen tečka', () => {
    expect(read('src/main.js')).toContain('setTimeout(() => { checkOnStart(); }, 4000);');
    const prof = read('src/screens/profiles.js');
    expect(prof).toContain('updateDot().then((on) => {');
    expect(prof).not.toMatch(/release\.version|notes|apkUrl/);
    expect(read('src/screens/player.js')).not.toMatch(/update\.js|checkForUpdate/);
    expect(read('src/screens/parent.js')).toContain('updatePanel({ panel, row, seg, backupNow, s })');
  });
  it('panel v Rodičích: ruční kontrola, potvrzení se zálohou, odložení, QR pro televizi, zapnutí webu', () => {
    const ui = read('src/ui/UpdatePanel.js');
    for (const t of ['Zkontrolovat aktualizace', 'Stáhnout aktualizaci', 'Připomenout později', 'Nejdřív zálohovat', 'Stáhnout a nainstalovat', 'Zapnout novou verzi', 'qrSvg(']) expect(ui).toContain(t);
    expect(ui).toContain("st.kind === 'android' && st.offer && st.offer.ok");
    // televize: QR, adresa APK a návod jen když jde nová verze nainstalovat přes stávající; jinak jen důvod
    expect(ui).toContain("st.kind === 'tv' && st.offer && st.offer.ok");
    const tvBad = ui.slice(ui.indexOf("(st.kind === 'android' || st.kind === 'tv')"), ui.indexOf("st.kind === 'file'"));
    expect(tvBad).toContain('APK_REASONS[');
    expect(tvBad).not.toMatch(/qrSvg|apkUrl|pageUrl|openExternal/);
    expect(ui).not.toMatch(/odinstalujte/i);
  });
  it('web: nová verze je čekající service worker, GitHub se na webu nekontroluje', () => {
    const core = read('src/core/update.js');
    expect(core).toContain("if ((await platform()) === 'web') return;");
    expect(core).toContain("webReg.waiting.postMessage({ type: 'skipWaiting' });");
    // jiné otevřené okno (může v něm běžet trénink) a opakovaný stisk novou verzi nezapnou
    expect(core).toContain("if (applying) return 'busy';");
    expect(core).toContain("if (w.windows > 1) { applying = false; return 'windows'; }");
    expect(core.indexOf("if (w.windows > 1) { applying = false; return 'windows'; }")).toBeLessThan(core.indexOf("postMessage({ type: 'skipWaiting' })"));
    expect(core.indexOf('applying = true;')).toBeLessThan(core.indexOf('const w = await webWaiting();')); // zámek ještě před čekáním
    // odkaz se otevře právě jednou
    expect(core).toContain("if (native) window.location.href = url; else window.open(url, '_blank', 'noopener');");
    const sw = read('src/pwa/sw.js');
    expect(sw).toContain("if (d && d.type === 'skipWaiting') { self.skipWaiting(); return; }");
    expect(sw).toContain("if (d && d.type === 'version')");
    expect(sw).not.toMatch(/addEventListener\('install'[^\n]*skipWaiting/); // sama od sebe se nová verze za běhu nezapne
  });
  it('odkazy otevírá jen na GitHub', () => {
    expect(read('src/core/update.js')).toContain("if (!/^https:\\/\\/github\\.com\\//.test(url)) return false;");
  });
  it('Android: nativní údaje o instalaci a žádné oprávnění instalovat balíčky', () => {
    expect(read('android/app/src/main/java/cz/kufi/fotbal/MainActivity.java')).toContain('registerPlugin(AppInfoPlugin.class);');
    const java = read('android/app/src/main/java/cz/kufi/fotbal/AppInfoPlugin.java');
    for (const k of ['"appId"', '"versionCode"', '"signer"', '"debuggable"', '"tv"', 'SHA-256']) expect(java).toContain(k);
    expect(read('android/app/src/main/AndroidManifest.xml')).not.toContain('REQUEST_INSTALL_PACKAGES');
  });
  it('CI: ladicí APK má jiný název a vydání je předběžné, text vydání nese strojový řádek', () => {
    const ci = read('.github/workflows/android-release.yml');
    expect(ci).toContain('APK_FILE=treninkova-podlozka-debug.apk');
    expect(ci).toContain("prerelease: ${{ env.APK_VARIANT != 'release' }}");
    expect(ci).toContain('body_path: release-notes.md');
    expect(ci).toContain('node scripts/release-notes.mjs "$APK_VARIANT" apk-certs.txt "$PKG" "$CODE" "$NAME" "$GITHUB_REF_NAME"');
    expect(ci).not.toContain('Signer #1'); // tvar řádku apksigner se nečte v shellu, ale ve skriptu s testy
    expect(ci).toContain('"$AAPT" dump badging "$APK_FILE"'); // údaje se čtou z výsledného APK
    expect(ci).toContain('set -euo pipefail');
    expect(ci).toContain('"$APKSIGNER" verify --print-certs "$APK_FILE" > apk-certs.txt'); // selhání ověření podpisu zastaví běh
    expect(ci.indexOf('name: Text vydání')).toBeLessThan(ci.indexOf('name: Vydání s APK')); // chyba kontroly zastaví běh před vydáním
  });
});

describe('text vydání z CI', () => {
  const changelog = '# Změny\n\n## Nevydáno\n\n## 1.6.0 – 2026-12-20\n\n### Přidáno\n- Aktualizace v Rodičích.\n\n## 1.5.0 – 2026-12-14\n- starší';
  it('vezme odstavec dané verze a připíše řádek, který aplikace umí přečíst', () => {
    expect(changelogSection(changelog, '1.6.0')).toBe('### Přidáno\n- Aktualizace v Rodičích.');
    expect(changelogSection(changelog, '9.9.9')).toBe('');
    const body = releaseBody({ changelog, version: '1.6.0', versionCode: 10600, applicationId: 'cz.kufi.fotbal', variant: 'release', signer: 'AB:'.repeat(32) });
    const r = releaseInfo(gh('v1.6.0', { body }), REPO);
    expect(r.notes).toEqual(['Aktualizace v Rodičích.']);
    expect(apkOffer(r, installed())).toEqual({ ok: true });
  });
  it('údaje ze skutečného APK musí sedět se zdroji a značkou, jinak se vydání zastaví', () => {
    const ok = { signer: 'AB:'.repeat(32), applicationId: 'cz.kufi.fotbal', versionCode: '10600', versionName: '1.6.0' };
    const exp = { version: '1.6.0', applicationId: 'cz.kufi.fotbal' };
    expect(verifyApk(ok, exp, 'v1.6.0')).toEqual([]);
    expect(verifyApk(ok, exp, '')).toEqual([]); // ruční běh bez značky
    expect(verifyApk({ ...ok, signer: '' }, exp, 'v1.6.0')).toHaveLength(1);
    expect(verifyApk({ ...ok, applicationId: 'cz.jina' }, exp, 'v1.6.0')).toHaveLength(1);
    expect(verifyApk({ ...ok, versionCode: '10500' }, exp, 'v1.6.0')).toHaveLength(1);
    expect(verifyApk({ ...ok, versionName: '1.5.0' }, exp, 'v1.6.0')).toHaveLength(1);
    expect(verifyApk(ok, exp, 'v1.6.1')).toHaveLength(1);
    expect(verifyApk({ ...ok, versionName: '1.6.0-beta' }, { ...exp, version: '1.6.0-beta' }, '').length).toBeGreaterThan(0);
  });
  it('otisk podpisu přečte z výpisu apksigner ve starém i novém tvaru; musí být právě jeden a mít 64 znaků', () => {
    const D = 'A1B2'.repeat(16); const d = D.toLowerCase();
    const old = `Signer #1 certificate DN: CN=Test\nSigner #1 certificate SHA-256 digest: ${d}\nSigner #1 certificate SHA-1 digest: ${'ab'.repeat(20)}\nSigner #1 certificate MD5 digest: ${'ab'.repeat(16)}\n`;
    expect(signerFromCerts(old)).toEqual({ signer: d, errors: [] });
    // novější apksigner: řádek pro každý rozsah verzí Androidu, stejný certifikát
    const neu = `Signer (minSdkVersion=24, maxSdkVersion=27) certificate DN: CN=Test\r\nSigner (minSdkVersion=24, maxSdkVersion=27) certificate SHA-256 digest: ${d}\r\nSigner (minSdkVersion=28, maxSdkVersion=2147483647) certificate SHA-256 digest: ${D}\r\n`;
    expect(signerFromCerts(neu)).toEqual({ signer: d, errors: [] });
    // build-tools 37: řádek podle schématu podpisu
    const v37 = `Verifies\nV2 Signer: certificate DN: CN=Test\nV2 Signer: certificate SHA-256 digest: ${d}\nV2 Signer: certificate SHA-1 digest: ${'ab'.repeat(20)}\nV3.1 Signer: certificate SHA-256 digest: ${d}\n`;
    expect(signerFromCerts(v37)).toEqual({ signer: d, errors: [] });
    expect(signerFromCerts(old).signer).toBe(signerFromCerts(v37).signer);
    expect(signerFromCerts(`Signer #1 certificate SHA-256 digest: ${d}\nV2 Signer: certificate SHA-256 digest: ${'cd'.repeat(32)}`)).toMatchObject({ signer: '', errors: [expect.stringContaining('víc různých')] });
    expect(signerFromCerts(`V2 Signer: certificate SHA-256 digest: ${d}\nV3 Signer: certificate SHA-256 digest: ${'cd'.repeat(32)}`).errors).toHaveLength(1);
    expect(signerFromCerts(`Signer #1 certificate SHA-256 digest: ${d}\nSource Stamp Signer certificate SHA-256 digest: ${'cd'.repeat(32)}`).signer).toBe(d);
    expect(signerFromCerts(`Signer #1 certificate SHA-256 digest: ${d}\nSigner #2 certificate SHA-256 digest: ${'cd'.repeat(32)}`).errors).toHaveLength(1);
    expect(signerFromCerts(`Signer #1 certificate SHA-256 digest: ${d.slice(2)}`).errors).toHaveLength(1);
    expect(signerFromCerts(`Signer #1 certificate SHA-1 digest: ${'ab'.repeat(20)}`).errors).toHaveLength(1);
    expect(signerFromCerts('').errors).toHaveLength(1);
    expect(signerFromCerts('DOES NOT VERIFY').signer).toBe('');
  });
  it('adresy se skládají z pevného repozitáře a ověřené značky; z textu vydání se žádná adresa ani HTML nepřebírá', () => {
    const r = releaseInfo(gh('v1.6.0', { html_url: 'https://evil.test/x', body: '- Viz https://evil.test/a a <a href="https://evil.test">tady</a> www.evil.test\n- <img src=x onerror=alert(1)> čistý text' }), REPO);
    expect(r.pageUrl).toBe(`https://github.com/${REPO}/releases/tag/v1.6.0`);
    expect(r.apkUrl).toBe(`https://github.com/${REPO}/releases/download/v1.6.0/${APK_NAME}`);
    expect(r.notes.join(' ')).not.toMatch(/evil|https?:|<|>/);
    expect(r.notes[1]).toBe('čistý text');
    const ui = fs.readFileSync('src/ui/UpdatePanel.js', 'utf8');
    expect(ui).toContain('li.textContent = n;');
    expect(ui).toContain('qrSvg(st.release.pageUrl)');
    expect(ui).not.toContain('RELEASES_PAGE');
  });
  it('ladicí sestavení se podle řádku nenabídne', () => {
    const body = releaseBody({ changelog, version: '1.6.0', versionCode: 10600, applicationId: 'cz.kufi.fotbal', variant: 'debug', signer: SIGNER });
    expect(apkOffer(releaseInfo(gh('v1.6.0', { body }), REPO), installed())).toEqual({ ok: false, reason: 'debug-release' });
  });
});

describe('QR kód pro televizi', () => {
  const URL_ = `https://github.com/${REPO}/releases/latest`;
  it('opravná slova odpovídají známému příkladu', () => {
    expect(rsEncode([32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17], 10)).toEqual([196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
  });
  it('matice má správnou velikost, hledací vzory, pruhy a formát L s maskou 0', () => {
    const m = qrMatrix(URL_); const n = m.length;
    expect(n).toBe(33); // verze 4
    const finder = ['1111111', '1000001', '1011101', '1011101', '1011101', '1000001', '1111111'];
    for (const [ox, oy] of [[0, 0], [n - 7, 0], [0, n - 7]]) finder.forEach((row, y) => expect(m[oy + y].slice(ox, ox + 7).map(Number).join('')).toBe(row));
    for (let i = 8; i < n - 8; i++) { expect(m[6][i]).toBe(i % 2 === 0); expect(m[i][6]).toBe(i % 2 === 0); }
    expect(m[n - 8][8]).toBe(true);
    // formát 111011111000100 (L, maska 0): bity 14…0 podél levého horního rohu
    const fmt = [...[0, 1, 2, 3, 4, 5, 7, 8].map((x) => m[8][x]), ...[7, 5, 4, 3, 2, 1, 0].map((y) => m[y][8])].map(Number).join('');
    expect(fmt).toBe('111011111000100');
    expect(qrMatrix('A').length).toBe(21);
    expect(() => qrMatrix('x'.repeat(200))).toThrow();
  });
  it('SVG má bílý podklad s klidovou zónou a vede na stránku vydání', () => {
    const svg = qrSvg(URL_);
    expect(svg).toContain('viewBox="0 0 41 41"');
    expect(svg).toContain('fill="#fff"');
    expect(fs.readFileSync('src/core/update.js', 'utf8')).toContain('export const RELEASES_PAGE = `https://github.com/${REPO}/releases/latest`;');
  });
});
