// Týdenní report pro trenéra: co jeden hráč za týden (pondělí až neděle, místní čas) odcvičil.
// Počítá se jen z historie tréninků. Výzvy dne se nezapočítávají (neukládá se, který den byly splněné).
// Čas je součet délek dokončených cviků, ne měřený pohyb, a report to o sobě říká.

/** Posun o celé dny v místním čase (bezpečně přes změnu času). */
export const addDays = (ts, n) => { const d = new Date(ts); d.setDate(d.getDate() + n); return d.getTime(); };
/** Pondělí 00:00 místního času v týdnu, do kterého čas patří. */
export function weekStart(ts) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // getDay: neděle = 0
  return d.getTime();
}
/** Poslední celý (uzavřený) týden před dneškem. */
export const lastClosedWeek = (now = Date.now()) => addDays(weekStart(now), -7);

const sum = (list, fn) => list.reduce((a, e) => a + (fn(e) || 0), 0);
const inRange = (e, from, to) => e.date >= from && e.date < to;

/**
 * Report jednoho hráče za týden začínající v `start` (pondělí 00:00).
 * history = záznamy tréninků (i jiných hráčů, vyfiltrují se); drillName = (id) => název cviku.
 */
export function weekReport(history, profileId, start, drillName = (id) => id) {
  const end = addDays(start, 7);
  const mine = history.filter((e) => e.profileId === profileId);
  const week = mine.filter((e) => inRange(e, start, end));
  const prevStart = addDays(start, -7);
  const prev = mine.filter((e) => inRange(e, prevStart, start));

  const days = Array.from({ length: 7 }, (_, i) => {
    const from = addDays(start, i); const to = addDays(start, i + 1);
    const list = week.filter((e) => inRange(e, from, to));
    return { date: from, sessions: list.length, seconds: sum(list, (e) => e.durationSec) };
  });

  const counts = new Map();
  week.forEach((e) => (e.drills || []).forEach((id) => counts.set(id, (counts.get(id) || 0) + 1)));
  const top = [...counts].map(([id, count]) => ({ name: drillName(id), count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'cs')).slice(0, 5);

  const seconds = sum(week, (e) => e.durationSec);
  const prevSeconds = sum(prev, (e) => e.durationSec);
  return {
    start, end: addDays(start, 6), // end = neděle (den, ne půlnoc po ní)
    days,
    activeDays: days.filter((d) => d.sessions > 0).length,
    sessions: week.length,
    // předčasně ukončené tréninky jdou poznat jen u záznamů, které to mají zapsané (starší záznamy ne)
    aborted: week.filter((e) => e.aborted === true).length,
    seconds,
    drillsTotal: sum(week, (e) => (e.drills || []).length),
    drillsDistinct: counts.size,
    top,
    prev: { sessions: prev.length, seconds: prevSeconds },
    deltaSeconds: seconds - prevSeconds,
  };
}

/** „45 s“, „12 min“, „1 h 5 min“ */
export function fmtDuration(sec) {
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s} s`;
  const min = Math.round(s / 60);
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`;
}
const dm = (ts) => { const d = new Date(ts); return `${d.getDate()}. ${d.getMonth() + 1}.`; };
/** „7. 12. – 13. 12. 2026“ (rok u začátku jen když se liší) */
export function fmtWeek(r) {
  const a = new Date(r.start); const b = new Date(r.end);
  return `${dm(r.start)}${a.getFullYear() !== b.getFullYear() ? ` ${a.getFullYear()}` : ''} – ${dm(r.end)} ${b.getFullYear()}`;
}
/** Věta o srovnání s předchozím týdnem. */
export function fmtDelta(r) {
  if (!r.sessions && !r.prev.sessions) return 'Také předchozí týden byl bez tréninku.';
  if (!r.prev.sessions) return 'Předchozí týden bez tréninku.';
  if (Math.abs(r.deltaSeconds) < 30) return 'Stejně času jako předchozí týden.';
  return r.deltaSeconds > 0 ? `O ${fmtDuration(r.deltaSeconds)} více než předchozí týden.` : `O ${fmtDuration(-r.deltaSeconds)} méně než předchozí týden.`;
}
export const DAY_LABELS = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'];
/** Název souboru bez diakritiky a mezer: report-jakub-2026-12-07.png */
export function reportFileName(label, start) {
  const d = new Date(start); const p = (n) => String(n).padStart(2, '0');
  const slug = (label || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24);
  return `report-${slug ? `${slug}-` : ''}${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.png`;
}
