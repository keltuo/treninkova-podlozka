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

// ---- měsíční přehled (obrazovka Můj pokrok) ----
/** První den měsíce 00:00 místního času. */
export function monthStart(ts) { const d = new Date(ts); return new Date(d.getFullYear(), d.getMonth(), 1).getTime(); }
/** Posun o celé měsíce; počítá se vždy od prvního dne, takže 31. nikdy nepřeteče do dalšího měsíce. */
export function addMonths(ts, n) { const d = new Date(ts); return new Date(d.getFullYear(), d.getMonth() + n, 1).getTime(); }
const daysIn = (start) => Math.round((addMonths(start, 1) - start) / 86400000);
const MONTHS = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
/** „prosinec 2026“ */
export const fmtMonth = (ts) => { const d = new Date(ts); return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };

const stats = (list) => ({
  sessions: list.length,
  seconds: sum(list, (e) => e.durationSec),
  activeDays: new Set(list.map((e) => { const d = new Date(e.date); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; })).size,
});

/**
 * Přehled jednoho hráče za měsíc začínající v `start` (první den 00:00).
 * days = dny měsíce s tréninky daného dne (nejstarší první); lead = počet prázdných buněk před prvním dnem (týden začíná pondělím).
 * prev = stejně dlouhá část předchozího měsíce: u běžícího měsíce dny 1 až dnešek, jinak celý měsíc.
 */
export function monthReport(history, profileId, start, drillName = (id) => id, now = Date.now()) {
  const end = addMonths(start, 1);
  const mine = history.filter((e) => e.profileId === profileId);
  const list = mine.filter((e) => inRange(e, start, end)).sort((a, b) => a.date - b.date);
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  const days = Array.from({ length: daysIn(start) }, (_, i) => {
    const from = addDays(start, i); const to = addDays(start, i + 1);
    const entries = list.filter((e) => inRange(e, from, to)).map((e) => ({
      date: e.date, seconds: e.durationSec || 0, stars: e.stars || 0,
      // předčasné ukončení se zapisuje až od verze 1.3.0; u starších záznamů se neví (null)
      aborted: e.aborted === true ? true : e.aborted === false ? false : null,
      drills: (e.drills || []).map(drillName),
    }));
    return {
      date: from, num: i + 1, sessions: entries.length, seconds: sum(entries, (e) => e.seconds),
      stars: entries.reduce((m, e) => Math.max(m, e.stars), 0), entries,
      today: from === today.getTime(), future: from > today.getTime(),
    };
  });
  const running = now >= start && now < end;
  const prevStart = addMonths(start, -1);
  // u běžícího měsíce se srovnává stejný počet dnů od začátku (nejvýš celý předchozí měsíc)
  const span = running ? Math.min(new Date(now).getDate(), daysIn(prevStart)) : daysIn(prevStart);
  const upTo = running ? addDays(today.getTime(), 1) : end;
  const cur = stats(list.filter((e) => e.date < upTo));
  const prev = stats(mine.filter((e) => inRange(e, prevStart, addDays(prevStart, span))));
  return { start, lead: (new Date(start).getDay() + 6) % 7, days, running, ...cur, prev, deltaSeconds: cur.seconds - prev.seconds };
}
/** Povzbudivá věta o srovnání s minulým měsícem. Horší měsíc se nevyčítá: obrazovku čte dítě. */
export function fmtMonthDelta(r) {
  if (!r.sessions) return r.running ? 'Tento měsíc ještě čeká na první trénink.' : 'V tomto měsíci nebyl žádný trénink.';
  if (!r.prev.sessions) return r.running ? 'Minulý měsíc bez tréninku, teď to jede!' : 'Měsíc předtím byl bez tréninku.';
  const part = r.running ? 've stejné části minulého měsíce' : 'minulý měsíc';
  if (r.deltaSeconds >= 30) return `O ${fmtDuration(r.deltaSeconds)} více než ${part}.`;
  return `${r.running ? 'Ve stejné části minulého měsíce' : 'Minulý měsíc'}: ${fmtDuration(r.prev.seconds)}.`;
}
/** „1 trénink“, „3 tréninky“, „5 tréninků“ */
export const pluralSessions = (n) => `${n} ${n === 1 ? 'trénink' : n >= 2 && n <= 4 ? 'tréninky' : 'tréninků'}`;
