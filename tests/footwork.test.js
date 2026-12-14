import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import drills from '../src/content/drills.json';
import { listMats, patternFor, directionKey } from '../src/config/mats.js';
import { footworkFor, stepAt, nextStepTime, demoPlan, geom, spot, sideOf, TECHNIQUES, CONTACT_POINTS, FOOT_COLORS, FOOT_LETTERS } from '../src/domain/footwork.js';

const byId = (id) => drills.find((d) => d.id === id);
const mats = listMats();
const uni = mats.find((m) => m.id === 'uniteam-90x60');
const fwOf = (id, mat = uni, hand = 'right') => footworkFor(byId(id), mat, patternFor(byId(id), mat), hand);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// bod na botě, kterým se noha dotýká (v souřadnicích podložky)
const contactAt = (mat, side, f) => { const { k } = geom(mat); const c = CONTACT_POINTS[f.contact]; return { x: f.x + (side === 'right' ? -1 : 1) * c.x * k, y: f.y + c.y * k }; };

describe('práce nohou: data', () => {
  it('techniku mají jen cviky s míčem a jen známou', () => {
    const marked = drills.filter((d) => d.footwork);
    expect(marked.map((d) => d.id).sort()).toEqual(['circle', 'combo', 'diag-both', 'diag-left', 'diag-right', 'drag-back', 'drag-back-left', 'drag-back-right', 'drag-combo-left', 'drag-combo-right', 'fast-feet',
      'forward-back', 'front-corners', 'pass-drag-both', 'side-push-left', 'side-push-right', 'side-to-side', 'sole-taps', 'stepover-pass-drag', 'triangle-left', 'triangle-right', 'zigzag']);
    marked.forEach((d) => { expect(TECHNIQUES[d.footwork], d.id).toBeTruthy(); expect(d.type || 'ball', d.id).toBe('ball'); });
  });
  it('přešlap není přeskok: cviky typu jump a step práci nohou nedostanou, ani kdyby ji měly zapsanou', () => {
    drills.filter((d) => d.type === 'jump' || d.type === 'step').forEach((d) => {
      expect(d.footwork, d.id).toBeUndefined();
      expect(footworkFor({ ...d, footwork: 'stepover' }, uni, patternFor(d, uni) || [1, 2], 'right'), d.id).toBeNull();
    });
  });
  it('levá je modrá s L, pravá žlutá s P', () => {
    expect(FOOT_COLORS).toEqual({ left: '#58cfff', right: '#ffcf54' });
    expect(FOOT_LETTERS).toEqual({ left: 'L', right: 'P' });
  });
  it('cvik bez techniky nebo s neznámou technikou nechá dosavadní ukázku', () => {
    expect(footworkFor(byId('w-drill'), uni, patternFor(byId('w-drill'), uni), 'right')).toBeNull();
    expect(footworkFor({ ...byId('sole-taps'), footwork: 'neznama' }, uni, [1], 'right')).toBeNull();
    expect(footworkFor(byId('sole-taps'), uni, null, 'right')).toBeNull();
  });
});

describe('práce nohou: společná pravidla na všech podložkách', () => {
  const cases = mats.flatMap((m) => drills.filter((d) => d.footwork).flatMap((d) => ['left', 'right'].map((hand) => [m, d, hand])));
  it('každý krok má obě nohy, text, míč a nohy se na konci kroku nekříží', () => {
    let built = 0;
    for (const [m, d, hand] of cases) {
      const fw = footworkFor(d, m, patternFor(d, m), hand);
      if (!fw) continue; // technika na podložce nesedí: zůstane dosavadní ukázka
      built++;
      expect(fw.beats, `${m.id}/${d.id}`).toBeCloseTo(fw.steps.reduce((a, s) => a + s.dur, 0));
      for (const s of fw.steps) {
        const tag = `${m.id}/${d.id}/${s.key}`;
        expect(s.text.length, tag).toBeGreaterThan(10);
        expect(s.dur, tag).toBeGreaterThan(0);
        expect(Number.isFinite(s.ball.x) && Number.isFinite(s.ball.y), tag).toBe(true);
        expect(s.feet.left && s.feet.right, tag).toBeTruthy();
        expect(s.feet.left.x, tag).toBeLessThan(s.feet.right.x); // levá zůstává vlevo od pravé
        for (const side of ['left', 'right']) {
          const f = s.feet[side];
          expect(['stand', 'move', 'touch'], tag).toContain(f.state);
          if (f.state === 'touch') {
            expect(CONTACT_POINTS[f.contact], tag).toBeTruthy();
            // vyznačená část boty opravdu leží na míči (podrážka shora, hrany na jeho obvodu)
            expect(dist(contactAt(m, side, f), s.ball), tag).toBeLessThanOrEqual(geom(m).R * 1.01);
          } else expect(f.contact, tag).toBeNull();
        }
        if (s.noTouch) expect(Object.values(s.feet).some((f) => f.state === 'touch'), tag).toBe(false);
      }
    }
    expect(built).toBeGreaterThan(20);
  });
  it('počet úderů ukázky odpovídá vzoru cviku; jen cvik na obě nohy, který jde pouze středem, ukáže vzor dvakrát (každou nohou jednou)', () => {
    for (const [m, d, hand] of cases) {
      const pat = patternFor(d, m); const fw = footworkFor(d, m, pat, hand);
      if (!fw) continue;
      const twice = d.footwork === 'route' && d.foot === 'both' && !pat.some((z) => sideOf(m, z));
      expect(fw.beats, `${m.id}/${d.id}`).toBe(Math.max(2, pat.length) * (twice ? 2 : 1));
    }
  });
  it('míč v každém kroku leží na zóně skutečného vzoru cviku na dané podložce', () => {
    for (const [m, d, hand] of cases) {
      const pat = patternFor(d, m); const fw = footworkFor(d, m, pat, hand);
      if (!fw) continue;
      fw.steps.forEach((s) => { expect(pat, `${m.id}/${d.id}`).toContain(s.zone); expect(dist(s.ball, spot(m, s.zone)), `${m.id}/${d.id}`).toBeLessThan(0.02); });
      expect([...new Set(fw.steps.map((s) => s.zone))].sort(), `${m.id}/${d.id}`).toEqual([...new Set(pat)].sort());
    }
  });
  it('základní podložka UNITEAM umí všechny tři techniky', () => {
    expect(fwOf('sole-taps').technique).toBe('sole-tap');
    expect(fwOf('side-to-side').technique).toBe('inside-pass');
    expect(fwOf('stepover-pass-drag').technique).toBe('stepover');
  });
  it('kde vzor na podložce nesedí, vrátí null (Diamond X má míč v rohu a zóny jen na jedné straně)', () => {
    const dx = mats.find((m) => m.id === 'diamond-x');
    expect(fwOf('side-to-side', dx)).toBeNull();
    expect(fwOf('stepover-pass-drag', dx)).toBeNull();
    expect(fwOf('sole-taps', dx).technique).toBe('sole-tap'); // dotyky na místě jdou všude
  });
});

describe('dotyky podrážkou', () => {
  it('začíná silnější nohou a nohy se střídají', () => {
    expect(fwOf('sole-taps', uni, 'right').steps.map((s) => `${s.active}:${s.key}`)).toEqual(['right:tap-on', 'right:tap-off', 'left:tap-on', 'left:tap-off']);
    expect(fwOf('sole-taps', uni, 'left').steps.map((s) => s.active)).toEqual(['left', 'left', 'right', 'right']);
  });
  it('míč stojí, dotýká se podrážka a druhá noha stojí na zemi', () => {
    const fw = fwOf('fast-feet');
    fw.steps.forEach((s) => expect(s.ball).toEqual(fw.steps[0].ball));
    const on = fw.steps[0];
    expect(on.feet.right).toMatchObject({ state: 'touch', contact: 'sole' });
    expect(on.feet.left).toMatchObject({ state: 'stand', contact: null });
    expect(fw.steps[1].feet.right.state).toBe('move'); // vrací se na zem
    expect(fw.steps[1].feet.right.y).toBeGreaterThan(on.feet.right.y);
  });
  it('nohy se vejdou do kresby: pod podložkou je jen 15 jednotek místa', () => {
    for (const m of mats) for (const d of drills.filter((x) => x.footwork)) {
      const f = footworkFor(d, m, patternFor(d, m), 'right'); if (!f) continue;
      const { len } = geom(m);
      f.steps.forEach((s) => ['left', 'right'].forEach((side) => expect(s.feet[side].y + len / 2, `${m.id}/${d.id}/${s.key}`).toBeLessThanOrEqual(m.viewBox[1] + 15)));
    }
  });
  it('cvik jen na jednu nohu klepe jen tou nohou (zrcadlově pro levou a pravou)', () => {
    const l = footworkFor({ ...byId('sole-taps'), foot: 'left' }, uni, [1], 'right');
    const r = footworkFor({ ...byId('sole-taps'), foot: 'right' }, uni, [1], 'left');
    expect(l.steps.map((s) => s.active)).toEqual(['left', 'left']);
    expect(r.steps.map((s) => s.active)).toEqual(['right', 'right']);
    const cx = spot(uni, 1).x;
    expect(l.steps[0].feet.left.x - cx).toBeCloseTo(-(r.steps[0].feet.right.x - cx), 1);
  });
});

describe('přihrávky mezi chodidly', () => {
  const fw = fwOf('side-to-side');
  it('na levé straně přijímá levá noha vnitřní stranou, na pravé pravá', () => {
    const recv = fw.steps.filter((s) => s.key === 'pass-receive');
    expect(recv.map((s) => s.active)).toEqual(['left', 'right']);
    recv.forEach((s) => {
      expect(sideOf(uni, s.zone)).toBe(s.active);
      expect(s.feet[s.active]).toMatchObject({ state: 'touch', contact: 'inside' });
      // míč je mezi chodidly: přijímající noha je na vnější straně míče
      if (s.active === 'left') expect(s.feet.left.x).toBeLessThan(s.ball.x); else expect(s.feet.right.x).toBeGreaterThan(s.ball.x);
    });
  });
  it('přes střed se míče nikdo nedotýká a čeká na něj noha na další straně', () => {
    const roll = fw.steps.filter((s) => s.key === 'pass-roll');
    expect(roll.map((s) => s.active)).toEqual(['right', 'left']);
    roll.forEach((s) => expect(Object.values(s.feet).every((f) => f.state === 'move' && !f.contact)).toBe(true));
  });
});

describe('přešlapování', () => {
  const fw = fwOf('stepover-pass-drag');
  it('jde po trojicích přešlápni, pošli, přitáhni a strany se střídají podle vzoru', () => {
    expect(fw.steps.map((s) => s.key)).toEqual(Array(4).fill(['so-over', 'so-push', 'so-drag']).flat());
    // začíná přešlapem nad míčem uprostřed; přitahuje se až míč, který je opravdu v boční zóně
    expect(dist(fw.steps[0].ball, spot(uni, 1))).toBeLessThan(0.02);
    fw.steps.forEach((s, i) => { if (s.key === 'so-drag') expect(fw.steps[i - 1].zone).not.toBe(1); });
    expect(fw.steps.filter((s) => s.key === 'so-push').map((s) => `${s.active}>${s.zone}`)).toEqual(['left>2', 'right>6', 'left>3', 'right>5']);
  });
  it('při přešlapu se míče nikdo nedotkne, míč stojí, jedna noha stojí a druhá ho obchází obloukem', () => {
    const { R } = geom(uni);
    fw.steps.filter((s) => s.key === 'so-over').forEach((s) => {
      expect(s.noTouch).toBe(true);
      const mover = s.feet[s.active]; const stay = s.feet[s.active === 'left' ? 'right' : 'left'];
      expect(mover).toMatchObject({ state: 'move', contact: null });
      expect(stay).toMatchObject({ state: 'stand', contact: null }); // přeskok by zvedl obě nohy
      expect(mover.via.length).toBeGreaterThanOrEqual(3);
      // dráha vede před míčem (nahoře) a střed boty se nikde nepřiblíží ke středu míče
      expect(Math.min(...mover.via.map((p) => p.y))).toBeLessThan(s.ball.y - R);
      [...mover.via.slice(1), mover].forEach((p) => expect(dist(p, s.ball)).toBeGreaterThan(R * 1.3)); // první bod je výchozí poloha po přitažení
      // přešlapuje noha opačná k té, která pak míč pošle
      const push = fw.steps[fw.steps.indexOf(s) + 1];
      expect(push.active).not.toBe(s.active);
    });
  });
  it('stojící noha se mezi kroky nepřemisťuje (stojí tam, kde naposledy došlápla)', () => {
    fw.steps.forEach((s, i) => {
      const prev = fw.steps[(i - 1 + fw.steps.length) % fw.steps.length];
      for (const side of ['left', 'right']) if (s.feet[side].state === 'stand') expect(dist(s.feet[side], prev.feet[side]), `${i} ${side}`).toBeLessThan(0.02);
    });
  });
  it('oblouk přešlapu začíná tam, kde noha právě je', () => {
    fw.steps.forEach((s, i) => {
      if (s.key !== 'so-over') return;
      const prev = fw.steps[(i - 1 + fw.steps.length) % fw.steps.length];
      expect(dist(s.feet[s.active].via[0], prev.feet[s.active])).toBeLessThan(0.02);
    });
  });
  it('do strany posílá vnější strana boty a zpět přitahuje podrážka', () => {
    fw.steps.filter((s) => s.key === 'so-push').forEach((s) => expect(s.feet[s.active]).toMatchObject({ state: 'touch', contact: 'outside' }));
    fw.steps.filter((s) => s.key === 'so-drag').forEach((s) => expect(s.feet[s.active]).toMatchObject({ state: 'touch', contact: 'sole' }));
    // přitahuje ta noha, která míč předtím poslala
    fw.steps.forEach((s, i) => { if (s.key === 'so-drag') expect(s.active).toBe(fw.steps[(i - 1 + fw.steps.length) % fw.steps.length].active); });
  });
  it('vzor se zónou uprostřed (bez strany) techniku nedostane', () => {
    expect(footworkFor(byId('stepover-pass-drag'), uni, [1, 4, 1, 2], 'right')).toBeNull();
    expect(footworkFor(byId('stepover-pass-drag'), uni, [1, 2, 1], 'right')).toBeNull();
  });
});

describe('vedení míče (V-cut a V-turn)', () => {
  const home = spot(uni, 1);
  it('V-cut: táž noha vnější stranou vytlačí šikmo a podrážkou přitáhne; druhá stojí', () => {
    for (const [id, f, zone, word] of [['diag-left', 'left', 3, 'šikmo doleva'], ['diag-right', 'right', 5, 'šikmo doprava']]) {
      const fw = fwOf(id); const o = f === 'left' ? 'right' : 'left';
      expect(fw.technique).toBe('lead');
      expect(fw.steps.map((s) => `${s.key}@${s.zone}`), id).toEqual([`lead-push@${zone}`, 'lead-drag@1']);
      expect(fw.steps[0].feet[f], id).toMatchObject({ state: 'touch', contact: 'outside' });
      expect(fw.steps[1].feet[f], id).toMatchObject({ state: 'touch', contact: 'sole' });
      expect(fw.steps[0].text, id).toContain(word);
      fw.steps.forEach((s) => { expect(s.active, id).toBe(f); expect(s.feet[o], id).toMatchObject({ state: 'stand', contact: null }); });
      // opěrná noha se za celou ukázku nehne
      expect(dist(fw.steps[0].feet[o], fw.steps[1].feet[o]), id).toBeLessThan(0.02);
      // vnější strana: míč leží na vnější straně pracovní nohy
      const push = fw.steps[0];
      if (f === 'left') expect(push.ball.x).toBeLessThan(push.feet.left.x); else expect(push.ball.x).toBeGreaterThan(push.feet.right.x);
    }
  });
  it('V-cut levou a pravou jsou zrcadlové', () => {
    const l = fwOf('diag-left'); const r = fwOf('diag-right');
    l.steps.forEach((s, i) => {
      expect(s.feet.left.x - home.x).toBeCloseTo(-(r.steps[i].feet.right.x - home.x), 1);
      expect(s.feet.left.y).toBeCloseTo(r.steps[i].feet.right.y, 1);
      expect(s.feet.left.contact).toBe(r.steps[i].feet.right.contact);
    });
  });
  it('V-turn: noha přitáhne podrážkou, vnitřní stranou pošle přes střed a na druhé straně přebírá druhá noha', () => {
    const fw = fwOf('diag-both');
    expect(fw.steps.map((s) => `${s.active}:${s.key}@${s.zone}`)).toEqual([
      'right:lead-send@1', 'left:lead-receive@3', 'left:lead-drag@1', 'left:lead-send@1', 'right:lead-receive@5', 'right:lead-drag@1',
    ]);
    const contact = (s) => s.feet[s.active].contact;
    expect(fw.steps.map(contact)).toEqual(['inside', 'sole', 'sole', 'inside', 'sole', 'sole']);
    // vysílající a přijímající noha jsou různé; přitahuje ta, která míč převzala
    fw.steps.forEach((s, i) => {
      const next = fw.steps[(i + 1) % fw.steps.length];
      if (s.key === 'lead-send') { expect(next.key).toBe('lead-receive'); expect(next.active).not.toBe(s.active); }
      if (s.key === 'lead-receive') { expect(next.key).toBe('lead-drag'); expect(next.active).toBe(s.active); expect(sideOf(uni, s.zone)).toBe(s.active); }
      if (s.key === 'lead-drag') { expect(next.key).toBe('lead-send'); expect(next.active).toBe(s.active); }
    });
    // při poslání vnitřní stranou leží míč mezi chodidly
    fw.steps.filter((s) => s.key === 'lead-send').forEach((s) => { expect(s.feet.left.x).toBeLessThan(s.ball.x); expect(s.feet.right.x).toBeGreaterThan(s.ball.x); });
    // hráč jde za míčem: při převzetí v rohu stojí druhá noha vedle míče, ne metr daleko u středu
    fw.steps.filter((s) => s.key === 'lead-receive').forEach((s) => {
      const o = s.active === 'left' ? 'right' : 'left';
      expect(dist(s.feet[o], s.ball)).toBeLessThan(geom(uni).R * 3);
      expect(s.feet[o].state).toBe('move');
    });
    // silnější noha na V-turn nemá vliv (nohu určuje strana zóny)
    expect(fwOf('diag-both', uni, 'left').steps).toEqual(fw.steps);
  });
  it('ukázka nezačíná přitažením míče, který leží uprostřed, a přitažení vždy následuje po zóně mimo střed', () => {
    for (const m of mats) for (const id of ['diag-left', 'diag-right', 'diag-both']) {
      const fw = fwOf(id, m); if (!fw) continue;
      expect(fw.steps[0].key, `${m.id}/${id}`).not.toBe('lead-drag');
      fw.steps.forEach((s, i) => { if (s.key === 'lead-drag') expect(fw.steps[i - 1].zone, `${m.id}/${id}`).not.toBe(1); });
    }
  });
  it('kde vzor nesedí, zůstane dosavadní ukázka', () => {
    const dx = mats.find((m) => m.id === 'diamond-x');
    ['diag-left', 'diag-right', 'diag-both'].forEach((id) => expect(fwOf(id, dx), id).toBeNull()); // míč v rohu, zóny jen vpravo a za míčem
    // zóna rovně před hráčem: chybí nárt, technika se nepoužije
    expect(footworkFor({ ...byId('diag-left'), footwork: 'lead' }, uni, [1, 4], 'right')).toBeNull();
    expect(footworkFor({ ...byId('diag-both') }, uni, [1, 3, 1, 4], 'right')).toBeNull();
    // cvik na levou nohu se zónou vpravo
    expect(footworkFor(byId('diag-left'), uni, [1, 5], 'right')).toBeNull();
  });
  it('směr sedí v obou osách: Šikmo vlevo jde doleva dopředu, Šikmo vpravo doprava dopředu, na každé podložce', () => {
    for (const m of mats) {
      for (const [id, key, word] of [['diag-left', 'dir_fl', 'šikmo doleva'], ['diag-right', 'dir_fr', 'šikmo doprava']]) {
        const fw = fwOf(id, m); if (!fw) continue;
        const push = fw.steps.find((s) => s.key === 'lead-push'); const h = spot(m, 1);
        expect(directionKey(m, 1, push.zone), `${m.id}/${id}`).toBe(key); // stejný směr, jaký při hře hlásí hlas
        expect(push.text, `${m.id}/${id}`).toMatch(new RegExp(`${word}\\.$`)); // bez „dozadu“
        expect(Math.sign(push.ball.x - h.x), `${m.id}/${id}`).toBe(id === 'diag-left' ? -1 : 1);
        expect(push.ball.y, `${m.id}/${id}`).toBeLessThan(h.y - m.ball.r); // dopředu = nahoru
      }
      const both = fwOf('diag-both', m); if (!both) continue;
      both.steps.filter((s) => s.key === 'lead-receive').forEach((s) => {
        expect(directionKey(m, 1, s.zone), `${m.id}/diag-both`).toBe(s.active === 'left' ? 'dir_fl' : 'dir_fr');
      });
    }
  });
  it('žádný text vedení míče neříká dozadu a zóna za míčem techniku vypne', () => {
    for (const m of mats) for (const id of ['diag-left', 'diag-right', 'diag-both']) {
      const fw = fwOf(id, m); if (fw) fw.steps.forEach((s) => expect(s.text, `${m.id}/${id}`).not.toContain('dozadu'));
    }
    const dx = mats.find((m) => m.id === 'diamond-x');
    expect(footworkFor(byId('diag-right'), dx, [1, 5], 'right')).toBeNull(); // (18,8;13,6) → (75;84) je doprava dozadu
    expect(footworkFor(byId('diag-right'), dx, [1, 2], 'right')).toBeTruthy(); // čistě do strany technika umí
  });
  it('Barevné puky: Šikmo vpravo a Šikmo střídavě míří do zóny 4 vpravo vpředu, ne do zóny 5 skoro vodorovně', () => {
    const dots = mats.find((m) => m.id === 'color-dots');
    expect(patternFor(byId('diag-right'), dots)).toEqual([1, 4]);
    expect(patternFor(byId('diag-both'), dots)).toEqual([1, 3, 1, 4]);
    expect(directionKey(dots, 1, 4)).toBe('dir_fr');
    expect(directionKey(dots, 1, 5)).toBe('dir_r');
    expect(directionKey(dots, 1, 3)).toBe('dir_fl');
  });
  it('podložky bez čísel znají polohu zón, takže hlas při hře hlásí skutečný směr (dřív vždy „šikmo vpravo dozadu“)', () => {
    for (const id of ['color-dots', 'citysports']) {
      const m = mats.find((x) => x.id === id);
      expect((m.badges || []).length, id).toBe(0);
      const pts = m.zones.map((z) => spot(m, z.id));
      expect(new Set(pts.map((p) => `${p.x},${p.y}`)).size, id).toBe(m.zones.length); // každá zóna jinde
      expect(directionKey(m, 1, 2), id).toBe('dir_l');
      expect(directionKey(m, 1, 3), id).toBe('dir_fl');
    }
    const city = mats.find((x) => x.id === 'citysports');
    expect(directionKey(city, 1, 4)).toBe('dir_f');
    expect(directionKey(city, 1, 5)).toBe('dir_fr');
    expect(directionKey(city, 1, 6)).toBe('dir_r');
    expect(directionKey(city, 4, 1)).toBe('dir_b');
  });
  it('na ostatních podložkách jdou všechny tři cviky', () => {
    for (const m of mats.filter((x) => x.id !== 'diamond-x')) for (const id of ['diag-left', 'diag-right', 'diag-both']) expect(fwOf(id, m), `${m.id}/${id}`).toBeTruthy();
  });
});

describe('vedení míče po číslech (nárt, vnitřní a vnější strana, podrážka)', () => {
  const seq = (id, mat = uni, hand = 'right') => fwOf(id, mat, hand).steps.map((s) => `${s.active[0]}:${s.zone}:${s.feet[s.active].contact}`);
  it('boční tlak: vnější stranou ven, vnitřní stranou zpět, pořád stejnou nohou', () => {
    expect(seq('side-push-left')).toEqual(['l:2:outside', 'l:1:inside']);
    expect(seq('side-push-right')).toEqual(['r:6:outside', 'r:1:inside']);
    expect(fwOf('side-push-left').steps[0].text).toBe('Levá noha: vnější stranou vytlač míč doleva.');
    expect(fwOf('side-push-right').steps[1].text).toBe('Pravá noha: vnitřní stranou vrať míč na střed.');
  });
  it('dopředu a zpět: nártem dopředu, podrážkou k sobě; nohy se střídají a začíná silnější', () => {
    expect(seq('forward-back', uni, 'right')).toEqual(['r:4:laces', 'r:1:sole', 'l:4:laces', 'l:1:sole']);
    expect(seq('forward-back', uni, 'left')).toEqual(['l:4:laces', 'l:1:sole', 'r:4:laces', 'r:1:sole']);
    expect(fwOf('forward-back').steps[0].text).toBe('Pravá noha: nártem tlač míč dopředu.');
  });
  it('nárt: noha je za míčem (blíž k hráči) a špička leží na jeho obvodu', () => {
    const s = fwOf('forward-back').steps[0]; const f = s.feet.right; const { R } = geom(uni);
    expect(f.y).toBeGreaterThan(s.ball.y + R);
    const c = contactAt(uni, 'right', f);
    expect(dist(c, s.ball)).toBeGreaterThan(R * 0.9); expect(dist(c, s.ball)).toBeLessThanOrEqual(R * 1.01);
    expect(c.y).toBeGreaterThan(s.ball.y);
  });
  it('přitáhni zpět: dopředu i zpět podrážkou (cvik si část boty přepisuje), jednostranné varianty jen svou nohou', () => {
    expect(seq('drag-back')).toEqual(['r:4:sole', 'r:1:sole', 'l:4:sole', 'l:1:sole']);
    expect(seq('drag-back-left')).toEqual(['l:4:sole', 'l:1:sole']);
    expect(seq('drag-back-right')).toEqual(['r:4:sole', 'r:1:sole']);
    expect(fwOf('drag-back-left').steps.map((s) => s.text)).toEqual(['Levá noha: podrážkou odval míč dopředu.', 'Levá noha: podrážkou přitáhni míč k sobě.']);
  });
  it('trojúhelník: vnější stranou do boku, nártem dopředu, podrážkou zpět', () => {
    expect(seq('triangle-left')).toEqual(['l:2:outside', 'l:3:laces', 'l:1:sole']);
    expect(seq('triangle-right')).toEqual(['r:6:outside', 'r:5:laces', 'r:1:sole']);
  });
  it('přihraj a přitáhni oběma: každou stranu obslouží její noha a míč přitáhne podrážkou', () => {
    expect(seq('pass-drag-both')).toEqual(['l:2:outside', 'l:1:sole', 'r:6:outside', 'r:1:sole']);
    expect(seq('pass-drag-both', uni, 'left')).toEqual(seq('pass-drag-both', uni, 'right')); // nohu určuje strana
  });
  it('přitáhni a tlač: podrážkou dopředu a zpět, pak vnější stranou do boku a vnitřní zpět', () => {
    expect(seq('drag-combo-left')).toEqual(['l:4:sole', 'l:1:sole', 'l:2:outside', 'l:1:inside']);
    expect(seq('drag-combo-right')).toEqual(['r:4:sole', 'r:1:sole', 'r:6:outside', 'r:1:inside']);
  });
  it('kombinace: do strany a šikmo noha na té straně, rovně dopředu noha, která míč právě má', () => {
    expect(seq('combo')).toEqual(['l:2:outside', 'l:1:inside', 'l:4:laces', 'l:1:sole', 'r:6:outside', 'r:1:inside', 'l:3:outside', 'l:1:sole', 'r:5:outside', 'r:1:sole']);
  });
  it('dokola a cik-cak: hráč jde s míčem, opěrná noha došlapuje vedle něj', () => {
    expect(seq('circle')).toEqual(['l:2:outside', 'l:3:laces', 'l:4:inside', 'r:5:outside', 'r:6:sole', 'r:1:inside']);
    expect(seq('zigzag')).toEqual(['l:2:outside', 'l:3:laces', 'l:1:sole', 'r:5:outside', 'r:6:sole', 'r:1:inside']);
    expect(fwOf('circle').steps[4].text).toBe('Pravá noha: podrážkou stáhni míč dozadu.');
    for (const id of ['circle', 'zigzag']) fwOf(id).steps.forEach((s) => {
      const o = s.active === 'left' ? 'right' : 'left';
      expect(dist(s.feet[o], s.ball), `${id}@${s.zone}`).toBeLessThan(geom(uni).R * 3.2);
    });
  });
  it('u cviků na místě opěrná noha stojí v základním postoji a nehne se', () => {
    for (const id of ['side-push-left', 'triangle-right', 'drag-combo-left', 'drag-back-right']) {
      const fw = fwOf(id); const o = fw.steps[0].active === 'left' ? 'right' : 'left';
      fw.steps.forEach((s) => { expect(s.feet[o].state, id).toBe('stand'); expect(dist(s.feet[o], fw.steps[0].feet[o]), id).toBeLessThan(0.02); });
    }
  });
  it('část boty odpovídá směru na každé podložce: nárt jen dopředu, podrážka k sobě nebo dozadu, vnější strana ven, vnitřní dovnitř', () => {
    let n = 0;
    for (const m of mats) for (const d of drills.filter((x) => x.footwork === 'route')) for (const hand of ['left', 'right']) {
      const pat = patternFor(d, m); const fw = footworkFor(d, m, pat, hand); if (!fw) continue;
      fw.steps.forEach((s, i) => {
        const tag = `${m.id}/${d.id}@${s.zone}`; const prev = fw.steps[(i - 1 + fw.steps.length) % fw.steps.length];
        const dx = s.ball.x - prev.ball.x; const dy = s.ball.y - prev.ball.y; const c = s.feet[s.active].contact; const sg = s.active === 'left' ? -1 : 1;
        const forced = d.footworkContacts || {};
        if (c === 'laces') { expect(dy, tag).toBeLessThan(0); expect(Math.abs(dx), tag).toBeLessThan(0.4 * -dy); }
        if (c === 'outside') expect(dx * sg, tag).toBeGreaterThan(0);
        if (c === 'inside') expect(dx * sg, tag).toBeLessThan(0);
        if (c === 'sole' && !forced.home && !forced.forward) expect(dy, tag).toBeGreaterThan(0);
        if (c !== 'sole') expect(s.text, tag).not.toContain('dozadu');
        if (d.foot === 'left' || d.foot === 'right') expect(s.active, tag).toBe(d.foot);
        n++;
      });
      expect(fw.steps[0].zone === 1 && dist(fw.steps[0].ball, spot(m, 1)) < 0.5, `${m.id}/${d.id}`).toBe(false); // nezačíná návratem na střed
    }
    expect(n).toBeGreaterThan(300);
  });
  it('cvik na jednu nohu se zónou na opačné straně techniku nepoužije (Diamond X má zóny jen vpravo)', () => {
    const dx = mats.find((m) => m.id === 'diamond-x');
    ['side-push-left', 'triangle-left', 'drag-combo-left'].forEach((id) => expect(fwOf(id, dx), id).toBeNull());
    expect(footworkFor(byId('side-push-left'), uni, [1, 6], 'right')).toBeNull();
  });
  it('přední rohy: míč jezdí mezi chodidly po přední řadě; kde by vnitřní strana posílala míč ven, technika se nepoužije', () => {
    const fw = fwOf('front-corners');
    expect(fw.technique).toBe('inside-pass');
    expect(fw.steps.map((s) => `${s.key}@${s.zone}`)).toEqual(['pass-receive@3', 'pass-roll@4', 'pass-receive@5', 'pass-roll@4']);
    const dots = mats.find((m) => m.id === 'color-dots'); // zóny 4 a 5 jsou obě vpravo, z 4 jde míč dál ven
    expect(fwOf('front-corners', dots)).toBeNull();
    expect(fwOf('side-to-side', dots) === null || fwOf('side-to-side', dots).technique === 'inside-pass').toBe(true);
  });
  it('obkroužení kolem opěrné nohy zatím zůstává na dosavadní ukázce (v pohledu shora bez otáčení hráče nejde nakreslit pravdivě)', () => {
    ['pass-around-left', 'pass-around-right'].forEach((id) => { expect(byId(id).footwork, id).toBeUndefined(); expect(fwOf(id), id).toBeNull(); });
  });
  it('základní podložka umí všech 15 nových cviků', () => {
    const ids = ['side-push-left', 'side-push-right', 'forward-back', 'drag-back', 'drag-back-left', 'drag-back-right', 'triangle-left', 'triangle-right',
      'pass-drag-both', 'drag-combo-left', 'drag-combo-right', 'front-corners', 'circle', 'combo', 'zigzag'];
    ids.forEach((id) => expect(fwOf(id), id).toBeTruthy());
    expect(ids.length).toBe(15);
  });
});

describe('časování, pauza a krokování ukázky', () => {
  const fw = fwOf('stepover-pass-drag'); const bm = 1000;
  it('stepAt najde krok podle času a po konci vzoru pokračuje dokola', () => {
    expect(stepAt(fw, 0, bm)).toMatchObject({ index: 0, lap: 0, start: 0, end: 500 });
    expect(stepAt(fw, 499, bm).index).toBe(0);
    expect(stepAt(fw, 500, bm).index).toBe(1);
    expect(stepAt(fw, 1000, bm)).toMatchObject({ index: 1, start: 500, end: 1500 });
    expect(stepAt(fw, 1500, bm)).toMatchObject({ index: 2, start: 1500, end: 2000 });
    expect(stepAt(fw, fw.beats * bm + 10, bm)).toMatchObject({ index: 0, lap: 1, serial: fw.steps.length });
  });
  it('stojící čas vrací pořád stejný krok (návrat z pauzy naváže tam, kde ukázka stála)', () => {
    const a = stepAt(fw, 1730, bm); const b = stepAt(fw, 1730, bm);
    expect(b).toEqual(a);
  });
  it('krokování projde všechny kroky po jednom a za koncem průchodu začne znovu', () => {
    const limit = fw.beats * bm; let t = 0; const seen = [stepAt(fw, t, bm).index];
    for (let i = 0; i < fw.steps.length - 1; i++) { t = nextStepTime(fw, t, bm, limit, 0); seen.push(stepAt(fw, t, bm).index); }
    expect(seen).toEqual(fw.steps.map((_, i) => i));
    expect(nextStepTime(fw, t, bm, limit, 0)).toBe(0);
  });
  it('krokování se nezasekne ani při neceločíselné délce úderu (skutečná tempa z přehrávače)', () => {
    for (const d of drills.filter((x) => x.footwork)) {
      const f = fwOf(d.id);
      for (const mul of [0.65, 0.71, 0.83, 1, 1.15]) for (const k of [1.2, 2.4]) {
        const beat = Math.round(60000 / (d.tempoBpm * mul)) * k; let t = beat * 0.137; const seen = [];
        for (let i = 0; i < f.steps.length * 3; i++) { t = nextStepTime(f, t, beat); seen.push(stepAt(f, t, beat).serial); }
        expect(seen, `${d.id} ${mul} ${k}`).toEqual(seen.map((_, i) => i + 1)); // každé stisknutí posune právě o jeden krok
      }
    }
  });
  it('pomalá ukázka práce nohou projde celý cyklus: krokování dojde na poslední krok a teprve pak na první', () => {
    for (const d of drills.filter((x) => x.footwork)) {
      const f = fwOf(d.id);
      for (const mul of [0.65, 0.77, 1, 1.15]) {
        const plan = demoPlan({ beat: Math.round(60000 / (d.tempoBpm * mul)) * 2.4, beats: f.beats, slow: true, wholeCycle: true });
        expect(plan.passMs, `${d.id} ${mul}`).toBeGreaterThanOrEqual(plan.cyc - 1e-6);
        expect(plan.passMs, `${d.id} ${mul}`).toBeGreaterThanOrEqual(12000);
        // Pomalu → Stop → Krok, jak to dělá přehrávač (limit = délka průchodu)
        let t = 0; const seen = [stepAt(f, t, plan.bm).index + 1];
        for (let i = 0; i < f.steps.length; i++) { t = nextStepTime(f, t, plan.bm, plan.passMs, 0); seen.push(stepAt(f, t, plan.bm).index + 1); }
        expect(seen, `${d.id} ${mul}`).toEqual([...f.steps.map((_, i) => i + 1), 1]); // 1 … poslední → 1
      }
    }
    // přešlap při 65 BPM a tempu 1: 8 úderů = 17 721,6 ms, do 12 s by se nevešel
    const so = byId('stepover-pass-drag'); const beat = Math.round(60000 / so.tempoBpm) * 2.4;
    expect(demoPlan({ beat, beats: 8, slow: true, wholeCycle: true }).passMs).toBeCloseTo(8 * beat, 3);
    expect(8 * beat).toBeGreaterThan(12000);
  });
  it('běžná ukázka a pomalá ukázka cviků bez práce nohou mají dosavadní délky', () => {
    expect(demoPlan({ beat: 1000, beats: 4 })).toMatchObject({ passMs: 8000, passes: 2, pvMs: 16000 });
    expect(demoPlan({ beat: 2013.6, beats: 2 })).toMatchObject({ passes: 2 });
    expect(demoPlan({ beat: 2013.6, beats: 2 }).passMs).toBeCloseTo(2 * 2 * 2013.6, 6);
    expect(demoPlan({ beat: 700, beats: 10 }).passMs).toBe(7000);
    expect(demoPlan({ beat: 2215.2, beats: 8, slow: true })).toMatchObject({ passMs: 12000, passes: 1, pvMs: 12000 });
  });
  it('zpomalení jen natáhne úder, pořadí kroků se nemění', () => {
    const fast = [0, 1, 2, 3].map((i) => stepAt(fw, i * 600, 1200).index);
    const slowed = [0, 1, 2, 3].map((i) => stepAt(fw, i * 1200, 2400).index);
    expect(slowed).toEqual(fast);
  });
});

describe('zapojení do přehrávače a do aplikace', () => {
  const player = fs.readFileSync('src/screens/player.js', 'utf8');
  it('ukázka z pauzy („Ukaž mi cvik“): trénink stojí, stav se uloží a vrátí, nic se nepřičítá', () => {
    expect(player).toContain("btn('Ukaž mi cvik', 'btn', showDrill)");
    // uloží fázi, čas i úder a vrátí je beze změny
    expect(player).toContain('const snap = { phase, t, beat, cdLast, curPass, wf, slow, fw, fwSerial, fwZone, hold,');
    expect(player).toContain('({ phase, t, beat, cdLast, curPass, wf, slow, fw, fwSerial, fwZone, hold } = s);');
    // ukázka z pauzy vynechá úvodní větu (again = true), nenuluje hlášky ani postup a nikdy nespustí odpočet
    const show = player.slice(player.indexOf('function showDrill()'), player.indexOf('function endPeek()'));
    expect(show).toContain("enter('preview', true, false);");
    expect(show).not.toMatch(/say\(|sayGroup\(|done\+\+|finish\(/);
    expect(player).toContain('if (!peek) said = { almost: false, praise: 0, next: false };');
    expect(player).toContain('if (!peek) setSeg(0);');
    expect(player).toContain("if (peek || demo) { if (t >= pvMs) enter('preview', true, slow, true); }");
    // každá cesta ven (OK, Zpět, dotyk, odchod na pozadí, Pokračovat) jde přes setPaused, které stav nejdřív vrátí
    const sp = player.slice(player.indexOf('function setPaused('), player.indexOf('function togglePauseMenu'));
    expect(sp.indexOf('if (peek) endPeek();')).toBeGreaterThan(0);
    expect(sp.indexOf('if (peek) endPeek();')).toBeLessThan(sp.indexOf('paused = p;'));
    expect(sp).toContain("if (!quiet && !fromPeek) sayGroup('pause'");
    expect(player).toContain("ctlBtn('Zpět do pauzy', () => setPaused(true, true), pk, false);");
    expect(player).toContain("ctlBtn('▶ Pokračovat', () => setPaused(false), pk);");
    // hotové cviky se počítají jen na jednom místě, při vstupu do odpočinku
    expect(player.match(/done\+\+/g)).toHaveLength(1);
  });
  it('„Vyzkoušet cvik“ v katalogu: jen ukázka dokola, bez tréninku, zápisu a změny výběru', () => {
    const cat = fs.readFileSync('src/screens/drills.js', 'utf8');
    // tlačítko je vedle karty (karta sama je tlačítko výběru), jen u dostupných cviků, a výběr nemění
    const fill = cat.slice(cat.indexOf('function fillGrid()'), cat.indexOf('if (!grid.children.length)'));
    expect(fill).toContain("if (ok) {\n            const t = btn(`${icon('play')}Vyzkoušet cvik`, 'btn', () => openDemo(d, t));");
    expect(fill).toContain('cell.append(c);');
    expect(fill).toContain('cell.append(t);');
    expect(fill).not.toContain('c.append(t)');
    const open = cat.slice(cat.indexOf('function openDemo('), cat.indexOf('const focusFirst'));
    expect(open).not.toMatch(/sel\.(add|delete|clear)|launch\(|go\('|settings\.save/);
    expect(open).toContain('workout: [d]');
    expect(open).toContain('demo: { close }');
    // katalog zůstane v paměti: po zavření se vrátí posun, tlačítko Zpět i fokus na stejné tlačítko
    expect(open).toContain('const scroll = body.scrollTop;');
    expect(open).toContain('body.scrollTop = scroll;');
    expect(open).toContain('onBack(goBack);');
    expect(open).toContain('(trigger.isConnected ? trigger : startBtn).focus({ preventScroll: true });');
    expect(open).toContain("head.style.display = 'none'; body.style.display = 'none';");
    expect(open).toContain('setAwake(true);');
    expect(open).toContain('setAwake(false);');
    // přehrávač v režimu ukázky: bez hudby, bez odpočtu a výsledku, OK i Zpět zavírají
    expect(player).toContain("} else { playMusic('bg_main'); enter('preview'); }");
    expect(player).toContain("document.addEventListener('visibilitychange', onHide);");
    expect(player).toMatch(/function closeDemo\(\) \{\s*silence\(\);[^}]*clearInterval\(timer\);\s*demo.close\(\);/);
    expect(player).toContain('onBack(demo ? closeDemo : togglePauseMenu);');
    expect(player).toContain("if (!e.repeat) closeDemo();");
    expect(player).toContain("if (!paused && !demo && !tvDemo()) setPaused(true);");
    expect(player).toContain("ctlBtn('✕ Zavřít', () => closeDemo(), pk, false);");
    expect(player).toContain("else if (demo && e.key.startsWith('Arrow')) e.preventDefault();");
    // zápis do historie a odměn dělá až výsledková obrazovka; ukázka se k ní nedostane jinudy než přes finish
    expect(player.match(/go\('result'/g)).toHaveLength(1);
    expect(player.match(/finish\(/g).length).toBe(3); // definice, konec posledního cviku, „Ukončit“ v pauze
  });
  it('práce nohou běží jen v ukázce; samotné cvičení, odpočet a hlas zůstávají na původním kódu', () => {
    expect(player).toMatch(/fw = p === 'preview' \? footworkFor\(/);
    expect(player).toContain('slow, wholeCycle: !!fw,'); // pomalá ukázka práce nohou se nesmí useknout
    expect(player).toMatch(/if \(!again\) \{ say\(`drill_\$\{d\.id\}`/);
    expect(player).toContain("const total = d.durationSec * 1000;");
    expect(player).toContain('const n = 3 - Math.floor(t / 1000);');
  });
  it('ovladač: šipky řídí ukázku jen při práci nohou, OK zůstává pauza tréninku', () => {
    for (const key of ['ArrowDown', 'ArrowRight']) expect(player).toMatch(new RegExp(`fwActive\\(\\) && e\\.key === '${key}'`));
    expect(player).toContain("(fwActive() || demo) && e.key === 'ArrowLeft'"); // „Znovu“ jde v ukázce z katalogu i bez práce nohou
    expect(player).toMatch(/\(e\.key === 'Enter' \|\| e\.key === ' '\) && !paused\) \{ e\.preventDefault\(\); setPaused\(true\); \}/);
  });
  it('zdrojové video ani prototyp se do aplikace nedostanou', () => {
    const src = ['src/domain/footwork.js', 'src/ui/FootworkView.js', 'src/screens/player.js'].map((f) => fs.readFileSync(f, 'utf8')).join('\n');
    expect(src).not.toMatch(/youtube|\.mp4|docs\/ukazky/i);
  });
});

describe('televize: krokování ukázky třemi tlačítky', () => {
  it('sousední krok jde dokola oběma směry, i z prvního na poslední', async () => {
    const { stepNeighbor } = await import('../src/domain/footwork.js');
    expect([0, 1, 2, 3].map((c) => stepNeighbor(c, 4, 1))).toEqual([1, 2, 3, 0]);
    expect([0, 1, 2, 3].map((c) => stepNeighbor(c, 4, -1))).toEqual([3, 0, 1, 2]);
    expect(stepNeighbor(-1, 4, 1)).toBe(0);  // nic ještě neběželo: vpřed = první krok
    expect(stepNeighbor(-1, 4, -1)).toBe(3); // vzad = poslední
    expect(stepNeighbor(0, 1, 1)).toBe(0);
    expect(stepNeighbor(0, 1, -1)).toBe(0);
    expect(stepNeighbor(9, 4, 1)).toBe(2);   // pořadové číslo z dalšího opakování
    expect(stepNeighbor(0, 0, 1)).toBe(0);
  });
  it('začátek kroku respektuje různé délky kroků a sedí s tím, co ukázka v ten čas kreslí', async () => {
    const { stepStart } = await import('../src/domain/footwork.js');
    const fw = { beats: 7, steps: [{ dur: 1 }, { dur: 2.5 }, { dur: 0.5 }, { dur: 3 }] };
    expect([0, 1, 2, 3].map((i) => stepStart(fw, i, 400))).toEqual([0, 400, 1400, 1600]);
    for (let i = 0; i < 4; i++) expect(stepAt(fw, stepStart(fw, i, 400) + 0.01, 400).index).toBe(i);
  });
  it('přehrávač: tři tlačítka jen na televizi a jen v ukázce, OK nezavírá, držené OK se neopakuje', () => {
    const src = fs.readFileSync('src/screens/player.js', 'utf8');
    expect(src).toContain("const tvBack = tvBtn('Krok vzad', () => tvStep(-1));");
    expect(src).toContain("const tvPlay = tvBtn('Stop', () => tvToggle());");
    expect(src).toContain("const tvFwd = tvBtn('Krok vpřed', () => tvStep(1));");
    expect(src).toContain("tvPlay.textContent = hold ? 'Start' : 'Stop';");
    expect(src).toContain("const tvDemo = () => tv && !!(demo || peek) && phase === 'preview' && !paused;");
    const keys = src.slice(src.indexOf('if (tvDemo()) { // televize v ukázce'), src.indexOf("if (demo && (e.key === 'Enter' || e.key === ' '))"));
    expect(keys).toContain("if (!e.repeat) { if (at < 0) tvFocus(); else tvBtns[at].click(); }");
    expect(keys).toContain("else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') e.preventDefault();");
    expect(keys).not.toMatch(/closeDemo|setPaused|demoSlow|demoReplay/); // OK ani šipky ukázku nezavřou, nezpomalí a nepustí znovu
    expect(keys.trim().endsWith('return;\n    }')).toBe(true);           // běžné zkratky se v TV ukázce nepoužijí
    // staré ovládání a hlasové tlačítko jsou na televizi v ukázce schované
    expect(src).toContain("if (on) { ctl.style.display = 'none'; pk.style.display = 'none';");
    expect(src).toContain("canSpeak() && !tvDemo() ? '' : 'none'");
    // krok zastaví přehrávání a hlas čte nový krok (narrate se volá při změně kroku)
    const st = src.slice(src.indexOf('function tvStep(dir) {'), src.indexOf('const tvFocus'));
    expect(st).toContain('hold = true;');
    expect(st).toContain('stepStart(fw, target, bm)');
    // cviky bez práce nohou: po polích podložky, přeskoky po stranách
    expect(st).toContain("const n = drillType(d) === 'jump' ? (d.sides || ['left', 'right']).length : Math.max(1, pat(d).length);");
    // Zpět zůstává: z katalogu zavře, z pauzy vrátí do pauzy
    expect(src).toContain('onBack(demo ? closeDemo : togglePauseMenu);');
    expect(src).toContain('onBack(() => setPaused(true, true));');
  });
  it('televize se pozná z nativního doplňku při startu; telefon a web zůstávají u dotykového ovládání', () => {
    const dev = fs.readFileSync('src/core/device.js', 'utf8');
    expect(dev).toContain('tv = !!(i && i.tv);');
    expect(fs.readFileSync('src/main.js', 'utf8')).toContain('detectDevice();');
    expect(fs.readFileSync('src/screens/player.js', 'utf8')).toContain('const tv = isTv();');
  });
});
