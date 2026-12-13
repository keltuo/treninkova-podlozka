// Ukázkový hráč pro vyzkoušení: odkaz ...?demo vytvoří hráče „Jakub“ s postupem za poslední dva měsíce (XP, týden, karty, historie).
// Nic nemaže: pokud už v prohlížeči nějací hráči jsou, nedělá se nic.
import { listProfiles, createProfile, saveProfile } from '../domain/profiles.js';
import { allCards } from '../domain/extras.js';
import { storage } from '../storage/index.js';

const SETS = [
  ['sole-taps', 'side-push-left', 'drag-back'],
  ['sole-taps', 'drag-back'],
  ['side-push-left', 'sole-taps', 'drag-back', 'side-push-left'],
];
/**
 * Ukázková historie: tréninky za posledních ~9 týdnů, pořád stejné (žádná náhoda), aby šel vidět měsíční přehled.
 * Vrací záznamy bez id a profileId. Dny: kolik dní zpět, v kolik hodin.
 */
export function demoHistory(now = Date.now()) {
  const back = [0, 2, 2, 4, 7, 8, 10, 13, 14, 14, 17, 20, 22, 23, 26, 29, 31, 33, 36, 37, 40, 43, 45, 48, 51, 54, 58, 61];
  return back.map((days, i) => {
    const d = new Date(now); d.setDate(d.getDate() - days); d.setHours(i % 3 === 0 ? 9 : 17, (i * 7) % 60, 0, 0);
    const date = Math.min(d.getTime(), now); // dnešní trénink nesmí být v budoucnosti
    const drills = SETS[i % SETS.length];
    return { date, durationSec: drills.length * 120, xp: drills.length * 20, drills, stars: 1 + ((i * 2) % 3), aborted: i % 9 === 4 };
  });
}

export async function ensureDemoPlayer() {
  if ((await listProfiles()).length) return null;
  const p = await createProfile({ name: 'Jakub', jersey: '24', team: 'cze' });
  // historie se zapisuje přímo (ne přes addHistory), aby ukázkové tréninky nepřičítaly XP
  const list = demoHistory();
  for (let i = 0; i < list.length; i++) await storage.put('history', { id: `demo-${i}`, profileId: p.id, ...list[i] });
  const fresh = await storage.get('profiles', p.id);
  fresh.cards = Object.fromEntries(allCards().filter((_, i) => i % 4 === 0 || i < 4).map((c) => [c.id, 1]));
  fresh.level = 2; fresh.matches = 2;
  await saveProfile(fresh);
  return fresh;
}
