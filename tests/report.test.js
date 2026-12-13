import { describe, it, expect } from 'vitest';
import { weekStart, lastClosedWeek, addDays, weekReport, fmtDuration, fmtWeek, fmtDelta, reportFileName } from '../src/domain/report.js';

const at = (y, m, d, h = 12, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const tr = (profileId, date, durationSec, drills, extra = {}) => ({ id: `${profileId}-${date}`, profileId, date, durationSec, xp: 10, drills, ...extra });
const NAMES = { a: 'Alfa', b: 'Beta', c: 'Cvik C' };
const name = (id) => NAMES[id] || id;

describe('týden', () => {
  it('začíná v pondělí o půlnoci místního času', () => {
    const mon = at(2026, 12, 7, 0);
    expect(weekStart(at(2026, 12, 7, 0, 0))).toBe(mon);
    expect(weekStart(at(2026, 12, 9, 15))).toBe(mon);
    expect(weekStart(at(2026, 12, 13, 23, 59))).toBe(mon); // neděle patří do týdne, který začal v pondělí
    expect(weekStart(at(2026, 12, 14, 0, 0))).toBe(at(2026, 12, 14, 0));
  });

  it('poslední uzavřený týden je ten před právě běžícím', () => {
    expect(lastClosedWeek(at(2026, 12, 13, 22))).toBe(at(2026, 11, 30, 0)); // neděle: týden 7.–13. ještě běží
    expect(lastClosedWeek(at(2026, 12, 14, 8))).toBe(at(2026, 12, 7, 0));
  });

  it('funguje přes konec roku a přes změnu času', () => {
    expect(weekStart(at(2027, 1, 2))).toBe(at(2026, 12, 28, 0));
    expect(addDays(at(2026, 12, 28, 0), 7)).toBe(at(2027, 1, 4, 0));
    const w = weekStart(at(2027, 3, 28, 12)); // neděle, kdy se mění čas
    expect(new Date(w).getHours()).toBe(0);
    expect(new Date(addDays(w, 7)).getHours()).toBe(0);
    expect(new Date(addDays(w, 7)).getDay()).toBe(1);
  });
});

describe('týdenní report', () => {
  const start = at(2026, 12, 7, 0);
  const history = [
    tr('p1', at(2026, 12, 7, 17), 300, ['a', 'b', 'a']),
    tr('p1', at(2026, 12, 7, 19), 120, ['b'], { aborted: true }),
    tr('p1', at(2026, 12, 10, 16), 240, ['a', 'c'], { aborted: false }),
    tr('p1', at(2026, 12, 13, 23, 59), 60, ['c']),          // neděle těsně před půlnocí: ještě tento týden
    tr('p1', at(2026, 12, 14, 0, 0), 999, ['a']),           // pondělí: už další týden
    tr('p1', at(2026, 12, 2, 12), 600, ['a']),              // předchozí týden
    tr('p2', at(2026, 12, 8, 12), 5000, ['b', 'b', 'b']),   // jiné dítě
  ];
  const r = weekReport(history, 'p1', start, name);

  it('sčítá jen vybraného hráče a jen daný týden', () => {
    expect(r.sessions).toBe(4);
    expect(r.seconds).toBe(720);
    expect(r.drillsTotal).toBe(7);
    expect(r.drillsDistinct).toBe(3);
    expect(JSON.stringify(r)).not.toContain('p2');
  });

  it('rozdělí tréninky po dnech od pondělí do neděle', () => {
    expect(r.days.map((d) => d.sessions)).toEqual([2, 0, 0, 1, 0, 0, 1]);
    expect(r.days.map((d) => d.seconds)).toEqual([420, 0, 0, 240, 0, 0, 60]);
    expect(r.activeDays).toBe(3);
    expect(new Date(r.days[0].date).getDay()).toBe(1);
    expect(new Date(r.end).getDay()).toBe(0);
  });

  it('nejčastější cviky řadí podle počtu, při shodě podle názvu, a ukazuje názvy, ne ID', () => {
    expect(r.top).toEqual([{ name: 'Alfa', count: 3 }, { name: 'Beta', count: 2 }, { name: 'Cvik C', count: 2 }]);
  });

  it('předčasně ukončené počítá jen tam, kde je to zapsané', () => {
    expect(r.aborted).toBe(1);
  });

  it('srovnává s předchozím týdnem', () => {
    expect(r.prev).toEqual({ sessions: 1, seconds: 600 });
    expect(r.deltaSeconds).toBe(120);
    expect(fmtDelta(r)).toBe('O 2 min více než předchozí týden.');
  });

  it('prázdný týden nespadne a dává nuly', () => {
    const e = weekReport(history, 'p1', at(2026, 6, 1, 0), name);
    expect([e.sessions, e.seconds, e.activeDays, e.drillsTotal, e.drillsDistinct, e.top.length]).toEqual([0, 0, 0, 0, 0, 0]);
    expect(e.days.length).toBe(7);
    expect(fmtDelta(e)).toBe('Také předchozí týden byl bez tréninku.');
  });

  it('neznámý hráč a záznam bez cviků nevadí', () => {
    expect(weekReport(history, 'nikdo', start, name).sessions).toBe(0);
    const odd = weekReport([{ profileId: 'p1', date: at(2026, 12, 8), durationSec: 90 }], 'p1', start, name);
    expect([odd.sessions, odd.seconds, odd.drillsTotal]).toEqual([1, 90, 0]);
  });

  it('týden přes konec roku', () => {
    const h = [tr('p1', at(2026, 12, 31, 18), 100, ['a']), tr('p1', at(2027, 1, 1, 10), 200, ['b'])];
    const y = weekReport(h, 'p1', at(2026, 12, 28, 0), name);
    expect(y.sessions).toBe(2);
    expect(fmtWeek(y)).toBe('28. 12. 2026 – 3. 1. 2027');
  });
});

describe('texty reportu', () => {
  it('délka', () => {
    expect(fmtDuration(0)).toBe('0 s');
    expect(fmtDuration(45)).toBe('45 s');
    expect(fmtDuration(720)).toBe('12 min');
    expect(fmtDuration(3600)).toBe('1 h');
    expect(fmtDuration(3900)).toBe('1 h 5 min');
  });

  it('rozsah týdne', () => {
    expect(fmtWeek({ start: at(2026, 12, 7, 0), end: at(2026, 12, 13, 0) })).toBe('7. 12. – 13. 12. 2026');
  });

  it('srovnání', () => {
    expect(fmtDelta({ sessions: 2, deltaSeconds: -300, prev: { sessions: 3 } })).toBe('O 5 min méně než předchozí týden.');
    expect(fmtDelta({ sessions: 2, deltaSeconds: 10, prev: { sessions: 3 } })).toBe('Stejně času jako předchozí týden.');
    expect(fmtDelta({ sessions: 2, deltaSeconds: 600, prev: { sessions: 0 } })).toBe('Předchozí týden bez tréninku.');
  });

  it('název souboru je bez diakritiky a bez interních ID', () => {
    expect(reportFileName('Kubík Č.', at(2026, 12, 7, 0))).toBe('report-kubik-c-2026-12-07.png');
    expect(reportFileName('', at(2026, 12, 7, 0))).toBe('report-2026-12-07.png');
  });
});

describe('měsíční přehled', async () => {
  const { monthStart, addMonths, monthReport, fmtMonth, fmtMonthDelta, pluralSessions } = await import('../src/domain/report.js');
  const dec = at(2026, 12, 1, 0);

  it('měsíc začíná prvním dnem a listování nepřeteče přes 31.', () => {
    expect(monthStart(at(2026, 12, 31, 23, 59))).toBe(dec);
    expect(addMonths(at(2027, 1, 1, 0), 1)).toBe(at(2027, 2, 1, 0));
    expect(addMonths(dec, 1)).toBe(at(2027, 1, 1, 0));
    expect(addMonths(dec, -1)).toBe(at(2026, 11, 1, 0));
    expect(fmtMonth(dec)).toBe('prosinec 2026');
  });

  it('kalendář má správný počet dnů a odsazení od pondělí', () => {
    const r = monthReport([], 'p1', dec, name, at(2026, 12, 14));
    expect(r.days.length).toBe(31);
    expect(r.lead).toBe(1); // 1. 12. 2026 je úterý
    expect(monthReport([], 'p1', at(2027, 2, 1, 0), name, at(2027, 3, 5)).days.length).toBe(28);
    expect(monthReport([], 'p1', at(2026, 11, 1, 0), name, at(2026, 12, 14)).lead).toBe(6); // neděle
    expect(r.days.filter((d) => d.today).map((d) => d.num)).toEqual([14]);
    expect(r.days[14].future).toBe(true);
  });

  const hist = [
    tr('p1', at(2026, 12, 3, 17), 360, ['a', 'b'], { stars: 2 }),
    tr('p1', at(2026, 12, 3, 19), 360, ['c'], { stars: 3, aborted: true }), // dva tréninky v jeden den
    tr('p1', at(2026, 12, 10, 9), 240, ['zmizely-cvik'], { aborted: false }),
    tr('p1', at(2026, 11, 5, 12), 300, ['a']),   // minulý měsíc, v prvních 14 dnech
    tr('p1', at(2026, 11, 25, 12), 900, ['a']),  // minulý měsíc, po 14. dni
    tr('p2', at(2026, 12, 4, 12), 9999, ['a']),
  ];

  it('dva tréninky v jeden den jsou jeden tréninkový den a dva tréninky', () => {
    const r = monthReport(hist, 'p1', dec, name, at(2026, 12, 14));
    expect([r.activeDays, r.sessions, r.seconds]).toEqual([2, 3, 960]);
    const d3 = r.days[2];
    expect([d3.sessions, d3.seconds, d3.stars]).toEqual([2, 720, 3]);
    expect(d3.entries.map((e) => e.aborted)).toEqual([null, true]); // starší záznam: neví se
    expect(d3.entries[0].drills).toEqual(['Alfa', 'Beta']);
    expect(r.days[9].entries[0].aborted).toBe(false);
    expect(JSON.stringify(r)).not.toContain('9999');
  });

  it('běžící měsíc se srovnává se stejnou částí minulého, uzavřený s celým', () => {
    const running = monthReport(hist, 'p1', dec, name, at(2026, 12, 14));
    expect(running.running).toBe(true);
    expect(running.prev).toEqual({ sessions: 1, seconds: 300, activeDays: 1 });
    expect(fmtMonthDelta(running)).toBe('O 11 min více než ve stejné části minulého měsíce.');
    const closed = monthReport(hist, 'p1', dec, name, at(2027, 1, 20));
    expect(closed.prev.seconds).toBe(1200);
    expect(fmtMonthDelta(closed)).toBe('Minulý měsíc: 20 min.'); // horší měsíc se nevyčítá
  });

  it('31. den se srovnává nejvýš s celým kratším měsícem', () => {
    const r = monthReport(hist, 'p1', dec, name, at(2026, 12, 31));
    expect(r.prev.seconds).toBe(1200);
  });

  it('prázdný měsíc a texty', () => {
    expect(fmtMonthDelta(monthReport(hist, 'p1', at(2026, 6, 1, 0), name, at(2026, 12, 14)))).toBe('V tomto měsíci nebyl žádný trénink.');
    expect(fmtMonthDelta(monthReport([], 'p1', dec, name, at(2026, 12, 14)))).toBe('Tento měsíc ještě čeká na první trénink.');
    expect([1, 3, 5].map(pluralSessions)).toEqual(['1 trénink', '3 tréninky', '5 tréninků']);
  });
});

describe('ukázková data a karta týdne', async () => {
  const { demoHistory } = await import('../src/dev/demo.js');
  const { weekGoalLabel } = await import('../src/domain/extras.js');

  it('ukázková historie pokrývá dva měsíce, není v budoucnosti a je pořád stejná', () => {
    const now = at(2026, 12, 14, 12);
    const h = demoHistory(now);
    expect(h.length).toBeGreaterThan(20);
    expect(Math.max(...h.map((e) => e.date))).toBeLessThanOrEqual(now);
    expect(now - Math.min(...h.map((e) => e.date))).toBeGreaterThan(55 * 86400000);
    expect(demoHistory(now)).toEqual(h);
    expect(h.some((e) => e.aborted)).toBe(true);
  });

  it('popisek cíle mluví o dnech', () => {
    expect(weekGoalLabel(3)).toBe('ze 3 dnů');
    expect(weekGoalLabel(5)).toBe('z 5 dnů');
  });
});
