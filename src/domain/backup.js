// Záloha a obnova dat (hráči, historie tréninků, vlastní tréninky) se slučováním.
// Obnova nic nepřepisuje: data ze zálohy se sloučí s tím, co v zařízení je. Stejnou zálohu lze načíst opakovaně bez následků.
// Stejná pravidla slučování použije i pozdější synchronizace mezi zařízeními.
import { storage, settings } from '../storage/index.js';

export const BACKUP_APP = 'treninkova-podlozka';
export const BACKUP_FORMAT = 1;

/** Obsah zálohy. PIN a nastavení zařízení (podložka, hlasitost) se nezálohují, patří ke konkrétnímu zařízení. */
export const buildBackup = ({ profiles, history, customWorkouts = [] }, now = Date.now()) => ({
  app: BACKUP_APP, format: BACKUP_FORMAT, exportedAt: now, profiles, history, customWorkouts,
});

/** Přečte text zálohy; při chybě vyhodí Error s hláškou pro rodiče. */
export function parseBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch (e) { throw new Error('Soubor není záloha této aplikace.'); }
  if (!data || data.app !== BACKUP_APP || !Array.isArray(data.profiles) || !Array.isArray(data.history)) throw new Error('Soubor není záloha této aplikace.');
  if (!(data.format <= BACKUP_FORMAT)) throw new Error('Záloha je z novější verze aplikace. Nejdřív aplikaci aktualizujte.');
  const ok = (x) => x && typeof x === 'object' && typeof x.id === 'string' && x.id;
  return {
    profiles: data.profiles.filter(ok),
    history: data.history.filter((e) => ok(e) && typeof e.profileId === 'string'),
    customWorkouts: Array.isArray(data.customWorkouts) ? data.customWorkouts.filter((w) => ok(w) && Array.isArray(w.ids)) : [],
  };
}

const norm = (s) => String(s || '').trim().toLocaleLowerCase('cs');
const idsOf = (p) => [p.id, ...(p.aliases || [])];
const maxNum = (a, b) => (a == null && b == null ? undefined : Math.max(a || 0, b || 0));
const maxMap = (a = {}, b = {}) => { const out = { ...a }; for (const [k, v] of Object.entries(b)) out[k] = Math.max(out[k] || 0, v || 0); return out; };
const sumXp = (list) => list.reduce((a, e) => a + (e.xp || 0), 0);

/**
 * Sloučí jednoho hráče ze dvou zařízení. localOnly / incomingOnly = jeho tréninky, které má jen jedna strana.
 *  - popisné údaje (jméno, dres, tým, úroveň…) se berou z později upravené strany
 *  - XP: k XP jedné strany se přičtou tréninky, které má navíc druhá; vezme se vyšší z obou výpočtů
 *    (XP ze zápasů a výzev druhé strany od posledního sloučení se takto nepřičtou, ale nic se nezapočítá dvakrát)
 *  - karty, rekordy a počitadla: vyšší hodnota
 */
export function mergeProfile(local, incoming, localOnly = [], incomingOnly = []) {
  const newer = (incoming.updatedAt || 0) > (local.updatedAt || 0) ? incoming : local;
  const older = newer === local ? incoming : local;
  const out = { ...older, ...newer, id: local.id };
  out.xp = Math.max((local.xp || 0) + sumXp(incomingOnly), (incoming.xp || 0) + sumXp(localOnly));
  if (local.cards || incoming.cards) out.cards = maxMap(local.cards, incoming.cards);
  if (local.records || incoming.records) out.records = maxMap(local.records, incoming.records);
  for (const k of ['matches', 'matchWins', 'challengeCount', 'warmupCount', 'challengeDay', 'warmupDay', 'updatedAt']) {
    const v = maxNum(local[k], incoming[k]); if (v !== undefined) out[k] = v;
  }
  out.createdAt = Math.min(local.createdAt || Infinity, incoming.createdAt || Infinity);
  if (!Number.isFinite(out.createdAt)) delete out.createdAt;
  const aliases = [...new Set([...idsOf(local), ...idsOf(incoming)])].filter((id) => id !== local.id);
  if (aliases.length) out.aliases = aliases; // pod těmito ID hráče znají jiná zařízení
  return out;
}

/**
 * Sloučí data zařízení (local) s daty ze zálohy (incoming). Nic nemaže. Vrací nový stav a přehled, co se změnilo.
 * Hráči se párují podle ID (i dřívějších, viz aliases). Hráč, kterého si rodina založila zvlášť na každém zařízení,
 * se spáruje podle jména, pokud je v zařízení právě jeden takový; jinak se přidá jako nový.
 */
export function mergeBackup(local, incoming) {
  const profiles = local.profiles.map((p) => ({ ...p }));
  const localIds = new Set(local.history.map((e) => e.id));
  const incomingIds = new Set(incoming.history.map((e) => e.id));
  const taken = new Set(); // místní hráči už spárovaní s někým ze zálohy
  const idMap = new Map(); // ID hráče v záloze -> ID hráče v zařízení
  const report = { added: [], merged: [], trainings: 0, workouts: 0 };
  const pairs = [];

  for (const inc of incoming.profiles) {
    const incIds = idsOf(inc);
    let i = profiles.findIndex((p, k) => !taken.has(k) && idsOf(p).some((id) => incIds.includes(id)));
    if (i < 0 && norm(inc.name)) {
      const same = profiles.map((p, k) => k).filter((k) => !taken.has(k) && !!profiles[k].isGuest === !!inc.isGuest && norm(profiles[k].name) === norm(inc.name));
      if (same.length === 1) i = same[0];
    }
    if (i < 0) { profiles.push({ ...inc }); taken.add(profiles.length - 1); incIds.forEach((id) => idMap.set(id, inc.id)); report.added.push(inc.name); continue; }
    taken.add(i);
    incIds.forEach((id) => idMap.set(id, profiles[i].id));
    pairs.push({ i, inc });
  }

  // tréninky ze zálohy, které v zařízení nejsou (přepsané na místní ID hráče); tréninky bez hráče se zahodí
  const fresh = incoming.history.filter((e) => !localIds.has(e.id) && idMap.has(e.profileId)).map((e) => ({ ...e, profileId: idMap.get(e.profileId) }));
  report.trainings = fresh.length;

  for (const { i, inc } of pairs) {
    const loc = profiles[i];
    const incomingOnly = fresh.filter((e) => e.profileId === loc.id);
    const localOnly = local.history.filter((e) => idsOf(loc).includes(e.profileId) && !incomingIds.has(e.id));
    profiles[i] = mergeProfile(loc, inc, localOnly, incomingOnly);
    report.merged.push(profiles[i].name);
  }

  const have = new Set((local.customWorkouts || []).map((w) => w.id));
  const newWorkouts = (incoming.customWorkouts || []).filter((w) => !have.has(w.id));
  report.workouts = newWorkouts.length;
  return { profiles, history: [...local.history, ...fresh], customWorkouts: [...(local.customWorkouts || []), ...newWorkouts], fresh, report };
}

/** Lidský popis výsledku obnovy. */
export function describeReport(r) {
  const parts = [];
  if (r.merged.length) parts.push(`sloučeno: ${r.merged.join(', ')}`);
  if (r.added.length) parts.push(`přidáno: ${r.added.join(', ')}`);
  parts.push(`nových tréninků: ${r.trainings}`);
  if (r.workouts) parts.push(`vlastních tréninků: ${r.workouts}`);
  return parts.join(' · ');
}

// ---- napojení na úložiště ----
const readLocal = async () => ({ profiles: await storage.list('profiles'), history: await storage.list('history'), customWorkouts: (await settings.load()).customWorkouts || [] });

/** Text zálohy všech dat v zařízení. */
export async function exportBackup() { return JSON.stringify(buildBackup(await readLocal())); }

/** Název souboru zálohy s dnešním datem. */
export const backupFileName = (now = new Date()) => `podlozka-zaloha-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}.json`;

/** Načte zálohu a sloučí ji s daty v zařízení; vrací přehled změn. */
export async function importBackup(text) {
  const incoming = parseBackup(text);
  const local = await readLocal();
  const out = mergeBackup(local, incoming);
  for (const p of out.profiles) await storage.put('profiles', p);
  for (const e of out.fresh) await storage.put('history', e);
  if (out.report.workouts) await settings.save({ customWorkouts: out.customWorkouts });
  return out.report;
}
