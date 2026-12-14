// Aktualizace aplikace: kontrola nového vydání, stav pro obrazovky a spuštění aktualizace. Pravidla jsou v src/domain/update.js.
//
// Co se kam posílá: jediný dotaz GET na veřejné API GitHubu (poslední stabilní vydání oficiálního repozitáře).
// Bez přihlášení, bez cookies, bez adresy stránky a bez jakýchkoli údajů o hráčích. Kontrolu jde v Rodičích vypnout.
// Když síť není nebo dotaz selže, aplikace běží dál beze změny.
//
// Kde se co kontroluje:
//   android / tv … GitHub (APK se šíří přes vydání); telefon a tablet stahují APK, televize ukáže QR kód
//   web (PWA)    … GitHub se nekontroluje; nová verze = čekající service worker, zapne se na přání rodiče
//   file         … kopie spuštěná ze souboru: GitHub, jen odkaz na stránku vydání
import { Capacitor, registerPlugin } from '@capacitor/core';
import { storage, settings } from '../storage/index.js';
import { APP_VERSION } from './version.js';
import links from '../config/links.json';
import { releaseInfo, dueForCheck, updateView, snoozeFor, apkOffer } from '../domain/update.js';

export const REPO = links.repo;
export const RELEASES_API = `https://api.github.com/repos/${REPO}/releases/latest`;
export const RELEASES_PAGE = `https://github.com/${REPO}/releases/latest`;
const KEY = 'update'; // vlastní záznam vedle nastavení: nejde do zálohy a nepřepisuje ho uložení nastavení
const TIMEOUT_MS = 8000;

const native = Capacitor.isNativePlatform() ? registerPlugin('AppInfo') : null;
let infoP = null;
/** Údaje o nainstalované Android aplikaci (balíček, versionCode, otisk podpisu, ladicí sestavení, televize); na webu null. */
export function installedInfo() {
  if (!native) return Promise.resolve(null);
  if (!infoP) infoP = native.get().then((d) => (d && d.appId ? d : null)).catch(() => null);
  return infoP;
}

/** 'tv' | 'android' | 'web' | 'file' */
export async function platform() {
  if (native) { const i = await installedInfo(); return i && i.tv ? 'tv' : 'android'; }
  return webReg || (typeof location !== 'undefined' && /^https?:$/.test(location.protocol) && !import.meta.env.DEV) ? 'web' : 'file';
}

export async function loadState() { try { return (await storage.get('settings', KEY)) || { id: KEY }; } catch (e) { return { id: KEY }; } }
async function saveState(patch) {
  const cur = await loadState();
  const next = { ...cur, ...patch, id: KEY };
  try { await storage.put('settings', next); } catch (e) { /* bez databáze platí jen do zavření */ }
  return next;
}

/**
 * Zeptá se na poslední vydání a uloží výsledek. Nikdy nevyhazuje chybu.
 * checkedAt = poslední úspěšná kontrola (ukazuje se rodiči), triedAt = poslední pokus včetně neúspěšného (omezuje automatiku).
 * Vrací { state, ok }. Starší nebo stejná verze, testovací vydání a cizí odkazy se uloží jako „nic nového“.
 */
export async function checkForUpdate({ fetchImpl = typeof fetch === 'function' ? fetch : null, now = Date.now() } = {}) {
  if (!fetchImpl) return { state: await saveState({ triedAt: now, error: 'network' }), ok: false };
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), TIMEOUT_MS) : null;
  try {
    const res = await fetchImpl(RELEASES_API, {
      method: 'GET', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
      headers: { Accept: 'application/vnd.github+json' }, signal: ctl ? ctl.signal : undefined,
    });
    if (res.status === 404) return { state: await saveState({ checkedAt: now, triedAt: now, release: null, error: null }), ok: true }; // žádné vydání
    if (!res.ok) return { state: await saveState({ triedAt: now, error: 'network' }), ok: false };
    const release = releaseInfo(await res.json(), REPO);
    return { state: await saveState({ checkedAt: now, triedAt: now, release, error: null }), ok: true };
  } catch (e) {
    return { state: await saveState({ triedAt: now, error: 'network' }), ok: false }; // dřívější nález zůstává, jen se poznamená chyba
  } finally { if (timer) clearTimeout(timer); }
}

/** Kontrola po spuštění aplikace: na pozadí, nejvýše jednou za 24 hodin, jen když je zapnutá a je síť. Na webu se nedělá. */
export async function checkOnStart(now = Date.now()) {
  try {
    if ((await platform()) === 'web') return;
    const s = await settings.load();
    if (s.updateCheck === false) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const st = await loadState();
    // počítá se i neúspěšný pokus (triedAt): bez sítě nebo při chybě serveru se dotaz neopakuje při každém startu
    if (!dueForCheck(Math.max(st.checkedAt || 0, st.triedAt || 0), now)) return;
    await checkForUpdate({ now });
  } catch (e) { /* aktualizace nesmí nikdy shodit start aplikace */ }
}

/** Vše, co obrazovky potřebují: platforma, běžící verze, nález a jestli jde APK nainstalovat přes tuhle aplikaci. */
export async function updateStatus(now = Date.now()) {
  const kind = await platform();
  if (kind === 'web') {
    const waiting = await webWaiting();
    return { kind, current: APP_VERSION, available: !!waiting, dot: !!waiting, release: waiting ? { version: waiting.version || '', notes: [] } : null, checkedAt: 0, error: null, snoozed: false, offer: null };
  }
  const view = updateView(await loadState(), APP_VERSION, now);
  const offer = view.available && kind !== 'file' ? apkOffer(view.release, await installedInfo()) : null;
  return { kind, current: APP_VERSION, ...view, offer };
}

/** Má u tlačítka Rodiče svítit tečka? (bez podrobností; ty jsou až za PINem) */
export async function updateDot() { try { return (await updateStatus()).dot; } catch (e) { return false; } }

export async function snooze(version, now = Date.now()) { await saveState({ snooze: snoozeFor(version, now) }); }

/** Otevře oficiální odkaz (APK nebo stránku vydání) mimo aplikaci: v Androidu ho převezme systémový prohlížeč. */
export function openExternal(url) {
  if (!/^https:\/\/github\.com\//.test(url)) return false;
  // právě jedno otevření: window.open s „noopener“ vrací vždy null, takže se podle výsledku nedá rozhodovat.
  // V aplikaci pro Android předá Capacitor cizí adresu systémovému prohlížeči; na webu se otevře nová záložka.
  if (native) window.location.href = url; else window.open(url, '_blank', 'noopener');
  return true;
}

// ---- web (PWA): nová verze čeká v service workeru ----
let webReg = null;
/** Zavolá src/core/pwa.js po registraci service workeru. */
export function setWebRegistration(reg) { webReg = reg; }
const askWorker = (worker, msg, ms = 1500) => new Promise((resolve) => {
  try {
    const ch = new MessageChannel();
    const t = setTimeout(() => resolve(null), ms);
    ch.port1.onmessage = (e) => { clearTimeout(t); resolve(e.data); };
    worker.postMessage(msg, [ch.port2]);
  } catch (e) { resolve(null); }
});
/** Čekající nová verze webu: { version } nebo null. Čeká jen worker, který nahrazuje běžící (ne první instalace). */
export async function webWaiting() {
  if (!webReg || !webReg.waiting || !navigator.serviceWorker.controller) return null;
  const d = await askWorker(webReg.waiting, { type: 'version' });
  return { version: d && typeof d.version === 'string' ? d.version : '', windows: d && d.windows > 0 ? d.windows : 1 };
}
/** Ruční kontrola na webu: požádá prohlížeč, ať se podívá po novém service workeru. */
export async function webCheck() {
  if (!webReg) return false;
  try { await webReg.update(); } catch (e) { return false; }
  const w = webReg.installing;
  if (w) await new Promise((resolve) => { const t = setTimeout(resolve, 20000); w.addEventListener('statechange', () => { if (w.state === 'installed' || w.state === 'redundant') { clearTimeout(t); resolve(); } }); });
  return true;
}
let applying = false;
/**
 * Zapne čekající verzi a znovu načte aplikaci. Volá se jen z Rodičů, tedy mimo trénink v tomto okně.
 * Vrací 'ok', 'none' (nic nečeká), 'busy' (už se zapíná; opakovaný stisk) nebo 'windows' (aplikace je otevřená i v jiném okně:
 * tam může běžet trénink a výměna souborů pod rukama by ho rozbila, proto se nic nezapne).
 * Funguje i bez připojení: nová verze je v tu chvíli už celá stažená.
 */
export async function webApply() {
  if (applying) return 'busy';
  applying = true; // hned, ještě před dotazem na service worker: ani dva rychlé stisky neprojdou souběžně
  const w = await webWaiting();
  if (!w || !webReg.waiting) { applying = false; return 'none'; }
  if (w.windows > 1) { applying = false; return 'windows'; }
  let done = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!done) { done = true; window.location.reload(); } });
  setTimeout(() => { applying = false; }, 10000); // kdyby se nová verze nezapnula, půjde to zkusit znovu
  webReg.waiting.postMessage({ type: 'skipWaiting' });
  return 'ok';
}
