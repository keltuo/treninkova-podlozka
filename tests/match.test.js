import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import { ROUNDS, ROUND_SEC, TIMED_SEC, PREP_SEC, ARM_MS, SELF_POINTS, roundPoints, maxRoundPoints, phasesFor, pickZones, matchScore, matchXp, hitRate, recordNote, repetitionHint } from '../src/domain/match.js';
import { listMats, patternFor } from '../src/config/mats.js';
import drills from '../src/content/drills.json';

describe('Zápas: pravidla', () => {
  it('s rozhodčím jsou body za rychlost a po limitu nic', () => {
    expect([0, 3.49, 3.5, 5.99, 6, 7.99, 8, 20].map((t) => roundPoints(t))).toEqual([3, 3, 2, 2, 1, 1, 0, 0]);
    expect(maxRoundPoints('ref')).toBe(15);
  });
  it('bez rozhodčího se čas nepočítá: zásah má pevnou cenu i po dlouhé cestě k ovladači', () => {
    expect([0.5, 7, 30, 120].map((t) => roundPoints(t, 'self'))).toEqual([SELF_POINTS, SELF_POINTS, SELF_POINTS, SELF_POINTS]);
    expect(maxRoundPoints('self')).toBe(ROUNDS * SELF_POINTS);
  });
  it('časy: 8 s na kolo, 30 s cvik, 5 s přípravy mimo měření, tlačítka se odjistí až po povelu', () => {
    expect([ROUNDS, ROUND_SEC, TIMED_SEC, PREP_SEC]).toEqual([5, 8, 30, 5]);
    expect(ARM_MS).toBeGreaterThanOrEqual(500);
    expect(ARM_MS).toBeLessThan(1500);
  });
  it('části zápasu: Kombinace začíná Koly', () => {
    expect(phasesFor('rounds')).toEqual(['rounds']);
    expect(phasesFor('timed')).toEqual(['timed']);
    expect(phasesFor('combo')).toEqual(['rounds', 'timed']);
  });
  it('čísla pro Kola: správný počet, jen z nabídky, žádné dvakrát po sobě', () => {
    for (let k = 0; k < 200; k++) {
      const z = pickZones([2, 3, 4, 5, 6]);
      expect(z).toHaveLength(ROUNDS);
      z.forEach((v, i) => { expect([2, 3, 4, 5, 6]).toContain(v); if (i) expect(v).not.toBe(z[i - 1]); });
    }
    expect(pickZones([4])).toEqual([4, 4, 4, 4, 4]);
    expect(pickZones([])).toEqual([]);
    expect(pickZones([2, 3], 4, () => 0.999)).toEqual([3, 2, 3, 2]);
  });
  it('skóre, XP, úspěšnost', () => {
    expect(matchScore('rounds', 9, 7)).toBe(9);
    expect(matchScore('timed', 9, 7)).toBe(7);
    expect(matchScore('combo', 9, 7)).toBe(16);
    expect(matchXp(0)).toBe(8);
    expect(matchXp(16)).toBe(24);
    expect(matchXp(500)).toBe(60);
    expect([0, 1, 3, 5].map((n) => hitRate(n))).toEqual([0, 20, 60, 100]);
  });
  it('porovnání s rekordem', () => {
    expect(recordNote(6, 0)).toBe('Nový rekord!');
    expect(recordNote(9, 6)).toBe('Nový rekord! (dřív 6)');
    expect(recordNote(6, 6)).toBe('Vyrovnaný rekord 6');
    expect(recordNote(4, 6)).toBe('Rekord 6, chybělo 2');
  });
  it('jedno opakování: klepání = dotyk, jinak celá cesta', () => {
    expect(repetitionHint([1])).toContain('jeden dotyk');
    expect(repetitionHint([1, 1])).toContain('jeden dotyk');
    expect(repetitionHint([1, 6])).toContain('celou cestu');
  });
});

describe('Zápas: zapojení v obrazovce', () => {
  const src = fs.readFileSync('src/screens/match.js', 'utf8');
  it('před každou částí úvod, příprava a teprve potom měření', () => {
    const run = src.slice(src.indexOf('const run = async'), src.indexOf('const finish = async'));
    expect(run).toMatch(/for \(const phase of phasesFor\(plan\.mode\)\) \{[\s\S]*await intro\(r, phase, plan, multi\);[\s\S]*await prep\(hud\);[\s\S]*await roundsPhase\(r, hud, plan\)/);
    expect(src).toContain('await sleep((PREP_SEC - 3) * 1000);');
    expect(src).toContain("say(`countdown_${n}`, { kind: 'urgent' })");
  });
  it('body jen po odjištění, jednou, ne při pauze; držené OK se zahodí', () => {
    expect(src).toContain("hud.hit.onclick = () => { if (hud.armed && !pausedAt) fin(roundPoints((now() - t0) / 1000, plan.judge)); };");
    expect(src).toContain('if (doneRound) return; doneRound = true;');
    expect(src).toContain('if (!hud.armed && !doneRound && e * 1000 >= ARM_MS) arm(true);');
    expect(src).toContain("if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();");
  });
  it('pauza zastaví herní čas, na pozadí se zapne sama a ukončení se potvrzuje', () => {
    expect(src).toContain('const now = () => (pausedAt || performance.now()) - pausedSum;');
    expect(src).toContain('if (document.hidden) pause();');
    expect(src).toContain('playing = true; pausedAt = 0; onBack(pause);');
    expect(src).toContain('Ukončit zápas');
    expect(src).not.toMatch(/performance\.now\(\) - t0/); // limity se měří herním časem
  });
  it('ovladač: pod pauzou a pod kartou odměny nejde nic ovládat', async () => {
    // obrazovka pod překryvem dostane inert a vrácená funkce ho zase sundá
    expect(src).toContain("kids.forEach((k) => k.setAttribute('inert', ''));");
    expect(src).toContain("return () => kids.forEach((k) => k.removeAttribute('inert'));");
    const pause = src.slice(src.indexOf('function pause()'), src.indexOf('function onHide()'));
    expect(pause.indexOf('const unshield = shield();')).toBeGreaterThan(0);
    expect(pause.indexOf('const unshield = shield();')).toBeLessThan(pause.indexOf('el.appendChild(box)')); // okno pauzy samo inert není
    expect(pause).toMatch(/pausedAt = 0; box\.remove\(\); pauseBox = null; unshield\(\);/);
    expect(src).toContain('const un = shield(); showCardReveal(el, pack, () => { un(); then(); });');
    // pojistka: klik mimo okno pauzy se během pauzy zahodí už v zachytávací fázi (i Enter z ovladače, který klik vyvolá)
    expect(src).toContain("if (pausedAt && pauseBox && !pauseBox.contains(e.target)) { e.stopPropagation(); e.preventDefault(); } }, true);");
    // správce fokusu prvky uvnitř inert přeskakuje
    expect(fs.readFileSync('src/core/focus.js', 'utf8')).toContain("!e.closest('[inert]')");
  });
  it('dotyk: viditelné tlačítko Pauza v úvodu i během hry, skóre vůči maximu podle režimu', () => {
    expect(src).toContain("btn('Pauza', 'btn', () => pause())");
    expect(src).toContain('acts.append(ready, pauseBtn());');
    expect(src).toContain('rightRow.append(pauseBtn(), right);');
    expect(src).toContain('`${r.points} / ${maxRoundPoints(plan.judge)} b.`');
    expect(src).toContain('${r.points} z ${maxRoundPoints(plan.judge)} b.`');
  });
  it('ve dvou stejné zadání, odveta ho zopakuje, odměny jen jednou', () => {
    expect(src).toContain("plan = { mode, judge: ids.length > 1 ? 'ref' : judge, ids, zones: mode === 'timed' ? [] : pickZones(zoneIds), drill };");
    expect(src).toContain('const z = plan.zones[i - 1];');
    expect(src).toContain('leaveTo(() => run(plan))');
    expect(src).toContain('if (plan.settled) return;');
    expect(src.match(/openPack\(/g)).toHaveLength(1);
    expect(src.match(/saveRecord\(/g)).toHaveLength(1);
    expect(src).toContain('if (alive && ep === epoch && !revealed) reveal(');
  });
  it('„Vyzkoušet cvik“ je ukázka přehrávače bez vlivu na skóre', () => {
    const demo = src.slice(src.indexOf('function openDemo('), src.indexOf('// ---------- příprava'));
    expect(demo).toContain('demo: { close }');
    expect(demo).not.toMatch(/points|count|saveProfile|pausedSum/);
  });
  it('povel čeká na doznění pochvaly', () => {
    expect(src).toMatch(/arm\(false\); head\(i\);\s*await quiet\(\);/);
  });
});

describe('Nákres cviku', () => {
  it('na každé podložce má cesty bez NaN a u vícezónového cviku aspoň jednu šipku', async () => {
    const made = [];
    const node = (tag) => ({ tag, attrs: {}, style: {}, children: [], setAttribute(k, v) { this.attrs[k] = String(v); }, appendChild(c) { this.children.push(c); }, append(...c) { this.children.push(...c); }, set innerHTML(v) {}, set textContent(v) {} });
    vi.stubGlobal('document', { createElementNS: (ns, tag) => { const n = node(tag); made.push(n); return n; }, createElement: (tag) => node(tag) });
    const { drillDiagram } = await import('../src/ui/DrillDiagram.js');
    for (const mat of listMats()) for (const d of drills) {
      const pat = patternFor(d, mat);
      if (!pat) continue;
      made.length = 0;
      drillDiagram(d, mat);
      const paths = made.filter((n) => n.tag === 'path' && n.attrs.d && n.attrs['marker-end']);
      for (const p of paths) expect(p.attrs.d, `${mat.id} ${d.id}`).not.toContain('NaN');
      if ((d.type || 'ball') !== 'jump' && new Set(pat).size > 1) expect(paths.length, `${mat.id} ${d.id}`).toBeGreaterThan(0);
    }
    vi.unstubAllGlobals();
  });
});
