// Práce nohou v ukázce před cvikem: z cviku, podložky a silnější nohy spočítá kroky pro obě chodidla a míč.
// Čistý výpočet bez DOM (kreslí ho src/ui/FootworkView.js). Souřadnice jsou v jednotkách podložky (viewBox), pohled hráče shora:
// hráč stojí dole za míčem, nahoře je "dopředu". Cvik si techniku volí polem "footwork" v drills.json;
// když technika na dané podložce nebo vzoru nesedí, vrací se null a přehrávač nechá dosavadní ukázku.

import { zonePoint } from '../config/mats.js';

export const FOOT_COLORS = { left: '#58cfff', right: '#ffcf54' }; // levá modrá (L), pravá žlutá (P)
export const FOOT_LETTERS = { left: 'L', right: 'P' };

// Místo dotyku na kopačce v jednotkách obrysu boty (levá noha, špička nahoru, vnitřní strana vpravo); pravá noha je zrcadlově.
export const CONTACT_POINTS = { sole: { x: 0.2, y: -6.5 }, inside: { x: 4.3, y: -2 }, outside: { x: -4.5, y: -2.5 }, laces: { x: 0, y: -8.6 } };
export const CONTACT_NAMES = { sole: 'podrážka', inside: 'vnitřní strana', outside: 'vnější strana', laces: 'nárt' };

const BOOT_LEN = 22.5; // délka obrysu kopačky v jeho vlastních jednotkách
const sgn = (foot) => (foot === 'left' ? -1 : 1);
const other = (foot) => (foot === 'left' ? 'right' : 'left');

/** Rozměry pro kreslení: R = poloměr živého míče, k = měřítko obrysu kopačky, len/wid = délka a šířka kopačky. */
export function geom(mat) {
  const R = mat.ball.r * 1.17;
  const k = (R * 2.4) / BOOT_LEN; // dětská kopačka je o něco delší než průměr míče
  return { R, k, len: BOOT_LEN * k, wid: 9.6 * k };
}

/** Kde na podložce leží míč v zóně (společné pravidlo s kreslením podložky). */
export const spot = (mat, id) => zonePoint(mat, id);

/** Strana zóny vůči výchozímu míči: 'left' | 'right' | null (střed). */
export function sideOf(mat, id) {
  const dx = spot(mat, id).x - spot(mat, 1).x;
  return dx < -12 ? 'left' : dx > 12 ? 'right' : null;
}

const round = (p) => ({ x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100, ...(p.rot ? { rot: p.rot } : {}) });
const foot = (p, state, contact = null, via = null) => ({ ...round(p), state, contact, ...(via ? { via: via.map(round) } : {}) });

/**
 * Základní postoj: chodidla vedle sebe pod míčem (špičky těsně za míčem). Pod podložkou je v kresbě jen úzký pruh místa,
 * takže když by pata vyjela ven, chodidla se posunou výš a rozestoupí se vedle míče.
 */
function stance(mat, f, c = spot(mat, 1)) {
  const { R, len, wid } = geom(mat);
  const free = c.y + R * 1.15 + len / 2;
  const max = mat.viewBox[1] + 14 - len / 2; // spodní okraj kresby (MatView: 15 jednotek pod podložkou)
  if (free <= max) return { x: c.x + sgn(f) * R * 1.2, y: free };
  return { x: c.x + sgn(f) * (R * 1.1 + wid / 2), y: Math.max(max, c.y + len * 0.15) };
}
/** Střed kopačky tak, aby zadaná část boty ležela na míči v bodě p. */
function touching(mat, f, p, contact) {
  const { R, k } = geom(mat);
  const c = CONTACT_POINTS[contact];
  if (contact === 'sole') return { x: p.x + sgn(f) * R * 0.18, y: p.y - c.y * k };
  // nárt: noha je za míčem a špičkou (šněrováním) se opírá o jeho bližší stranu
  if (contact === 'laces') return { x: p.x + sgn(f) * R * 0.25, y: p.y + R * 0.95 - c.y * k };
  // vnitřní strana: míč leží mezi chodidly; vnější strana: míč je na vnější straně nohy
  const out = contact === 'outside' ? -1 : 1;
  return { x: p.x + sgn(f) * out * (R * 0.95 + Math.abs(c.x) * k), y: p.y - c.y * k };
}

// ---- techniky ----
// Každá vrací kroky jednoho opakování vzoru. Krok: { key, text, dur (v úderech cviku), ball, zone, active, noTouch, feet: { left, right } }.
// Chodidlo: { x, y, state: 'stand' | 'move' | 'touch', contact: null | 'sole' | 'inside' | 'outside' | 'laces', via?: body oblouku (mohou mít rot = natočení boty ve stupních) }.

/** Dotyky podrážkou: míč stojí, noha se položí shora na míč a vrátí se na zem; nohy se střídají. */
function soleTap(drill, mat, pattern, hand) {
  const home = spot(mat, 1);
  if (!pattern.every((z) => Math.hypot(spot(mat, z).x - home.x, spot(mat, z).y - home.y) < 0.5)) return null;
  const single = drill.foot === 'left' || drill.foot === 'right';
  const first = single ? drill.foot : (hand === 'left' ? 'left' : 'right');
  const order = single ? [first] : [first, other(first)];
  const steps = [];
  for (const f of order) {
    const o = other(f); const name = f === 'left' ? 'Levá' : 'Pravá';
    steps.push({ key: 'tap-on', text: `${name} noha: polož podrážku na míč.`, dur: 0.5, ball: round(home), zone: 1, active: f, noTouch: false,
      feet: { [f]: foot(touching(mat, f, home, 'sole'), 'touch', 'sole'), [o]: foot(stance(mat, o), 'stand') } });
    steps.push({ key: 'tap-off', text: `${name} noha: zpátky na zem. Míč stojí.`, dur: 0.5, ball: round(home), zone: 1, active: f, noTouch: false,
      feet: { [f]: foot(stance(mat, f), 'move'), [o]: foot(stance(mat, o), 'stand') } });
  }
  return steps;
}

/** Přihrávky mezi chodidly: míč jezdí ze strany na stranu, na každé straně ho vnitřní stranou zastaví a pošle zpět bližší noha. */
function insidePass(drill, mat, pattern) {
  const sides = pattern.map((z) => sideOf(mat, z));
  if (!sides.includes('left') || !sides.includes('right')) return null;
  const { R } = geom(mat);
  const beside = (f, p) => ({ x: p.x + sgn(f) * R * 2.3, y: p.y + R * 0.35 }); // noha, která se míče nedotýká, stojí vedle něj
  // vnitřní strana posílá míč dovnitř (k druhé noze): další zóna proto musí ležet směrem ke středu, jinak technika nesedí
  const n = pattern.length;
  if (pattern.some((z, i) => sides[i] && sgn(sides[i]) * (spot(mat, pattern[(i + 1) % n]).x - spot(mat, z).x) > -mat.ball.r)) return null;
  return pattern.map((z, i) => {
    const p = spot(mat, z); const sd = sides[i];
    if (sd) { // míč dojel na stranu: přijímá a vrací ho noha na té straně, druhá došlápne vedle
      const o = other(sd);
      return { key: 'pass-receive', text: `${sd === 'left' ? 'Levá' : 'Pravá'} noha: vnitřní stranou pošli míč zpátky.`, dur: 1, ball: round(p), zone: z, active: sd, noTouch: false,
        feet: { [sd]: foot(touching(mat, sd, p, 'inside'), 'touch', 'inside'), [o]: foot(beside(o, p), 'stand') } };
    }
    // míč jede přes střed: obě nohy se přesouvají za ním, první jde ta, která bude přijímat
    let next = null;
    for (let j = 1; j <= pattern.length && !next; j++) next = sides[(i + j) % pattern.length];
    return { key: 'pass-roll', text: `Míč jede přes střed. ${next === 'left' ? 'Levá' : 'Pravá'} noha na něj čeká.`, dur: 1, ball: round(p), zone: z, active: next, noTouch: false,
      feet: { [next]: foot(beside(next, p), 'move'), [other(next)]: foot(beside(other(next), p), 'move') } };
  });
}

/** Přešlapování: noha obkrouží míč bez dotyku, druhá ho vnější stranou pošle do strany a podrážkou přitáhne zpět. Přešlap není přeskok: druhá noha stojí. */
function stepover(drill, mat, pattern) {
  if (pattern.length < 2 || pattern.length % 2) return null;
  const home = spot(mat, 1);
  const atHome = (z) => Math.hypot(spot(mat, z).x - home.x, spot(mat, z).y - home.y) < 0.5;
  const pairs = [];
  for (let i = 0; i < pattern.length; i += 2) {
    const sd = sideOf(mat, pattern[i + 1]);
    if (!atHome(pattern[i]) || !sd) return null;
    pairs.push({ zone: pattern[i + 1], side: sd });
  }
  const { R, len, wid } = geom(mat);
  const landed = (f) => ({ x: home.x + sgn(f) * (R + wid / 2 + 2.5), y: home.y - R * 0.2 }); // kam došlápne noha po přešlapu
  // Dráha přešlapu: za míčem (bota natočená napříč, aby se vešla), po vnitřní straně dopředu, před míčem ven. Nikde se míče nedotkne.
  const loop = (f) => [
    { x: home.x, y: home.y + R + wid / 2 + 1, rot: -sgn(f) * 90 },
    { x: home.x - sgn(f) * R * 1.75, y: home.y - R, rot: -sgn(f) * 25 },
    { x: home.x + sgn(f) * R * 0.1, y: home.y - R - len / 2 - 1 },
  ];
  const steps = [];
  pairs.forEach((pr, i) => {
    const prev = pairs[(i - 1 + pairs.length) % pairs.length];
    const S = pr.side; const O = other(S); const P = prev.side; const dir = S === 'left' ? 'doleva' : 'doprava';
    // 1) noha, která míč poslala pryč, ho podrážkou přitáhne zpátky na střed
    steps.push({ key: 'so-drag', text: `${P === 'left' ? 'Levá' : 'Pravá'} noha: podrážkou přitáhni míč zpátky.`, dur: 0.5, ball: round(home), zone: 1, active: P, noTouch: false,
      feet: { [P]: foot(touching(mat, P, home, 'sole'), 'touch', 'sole'), [other(P)]: foot(landed(other(P)), 'stand') } });
    // 2) přešlap: noha jde zevnitř před míčem ven a došlápne vedle něj; míče se nedotkne a druhá noha stojí
    const from = P === O ? touching(mat, O, home, 'sole') : landed(O); // přešlapuje většinou noha, která právě přitáhla míč
    const via = loop(O);
    steps.push({ key: 'so-over', text: `${O === 'left' ? 'Levá' : 'Pravá'} noha: obkruž míč. Bez dotyku!`, dur: 0.5, ball: round(home), zone: 1, active: O, noTouch: true,
      feet: { [O]: foot(landed(O), 'move', null, [from, ...via]), [S]: foot(P === S ? stance(mat, S) : landed(S), 'stand') } });
    // 3) druhá noha vnější stranou pošle míč na svou stranu a jde s ním
    const p = spot(mat, pr.zone);
    steps.push({ key: 'so-push', text: `${S === 'left' ? 'Levá' : 'Pravá'} noha: vnější stranou pošli míč ${dir}.`, dur: 1, ball: round(p), zone: pr.zone, active: S, noTouch: false,
      feet: { [S]: foot(touching(mat, S, p, 'outside'), 'touch', 'outside'), [O]: foot(landed(O), 'stand') } });
  });
  // Ukázka začíná přešlapem (míč leží uprostřed); přitažení přijde až po tom, co ho noha poslala do strany.
  steps.push(steps.shift());
  return steps;
}

/** Slovní směr pohybu míče z bodu a do bodu b z pohledu hráče (nahoře = dopředu). */
function dirWord(a, b) {
  const dx = b.x - a.x; const dy = b.y - a.y;
  if (Math.abs(dy) < 0.4 * Math.abs(dx)) return dx < 0 ? 'doleva' : 'doprava';
  if (Math.abs(dx) < 0.4 * Math.abs(dy)) return dy < 0 ? 'dopředu' : 'dozadu';
  return `šikmo ${dx < 0 ? 'doleva' : 'doprava'}${dy < 0 ? '' : ' dozadu'}`;
}

/**
 * Vedení míče: pracovní noha jde s míčem, opěrná stojí pod ním. Část boty plyne ze směru:
 * k sobě na střed = podrážka, od sebe na vlastní stranu = vnější strana, přes tělo = vnitřní strana.
 * Cvik na jednu nohu (V-cut): táž noha přitáhne a vytlačí. Cvik na obě nohy (V-turn): noha přitáhne míč na střed,
 * vnitřní stranou ho pošle přes střed a na druhé straně ho podrážkou převezme druhá noha.
 * Zónu rovně před hráčem (bez strany) technika zatím neumí (chybí nárt) a vrací null.
 */
function lead(drill, mat, pattern) {
  const home = spot(mat, 1);
  const atHome = (z) => Math.hypot(spot(mat, z).x - home.x, spot(mat, z).y - home.y) < 0.5;
  const single = drill.foot === 'left' || drill.foot === 'right';
  const n = pattern.length;
  if (n < 2) return null;
  const sides = pattern.map((z) => (atHome(z) ? 'home' : sideOf(mat, z)));
  if (sides.some((sd) => !sd) || !sides.some((sd) => sd !== 'home')) return null;
  // míč se vede od sebe nebo do strany: zóna za míčem (blíž k hráči) by dala nesmyslný směr „dozadu“ (Diamond X)
  if (pattern.some((z) => spot(mat, z).y - home.y > mat.ball.r)) return null;
  // cvik na jednu nohu vede míč jen na její stranu; cvik na obě nohy potřebuje zóny vlevo i vpravo (jinak zůstane dosavadní ukázka)
  if (single ? sides.some((sd) => sd !== 'home' && sd !== drill.foot) : !(sides.includes('left') && sides.includes('right'))) return null;
  const { R, wid } = geom(mat);
  const sidedBefore = (i) => { for (let j = 1; j <= n; j++) { const sd = sides[(i - j + n) % n]; if (sd !== 'home') return sd; } return null; };
  const sidedAfter = (i) => { for (let j = 1; j <= n; j++) { const sd = sides[(i + j) % n]; if (sd !== 'home') return sd; } return null; };
  const name = (f) => (f === 'left' ? 'Levá' : 'Pravá');
  // Opěrná noha: u cviku na jednu nohu stojí v základním postoji (hráč se za míčem jen natahuje). U cviku na obě nohy
  // jde hráč za míčem, takže mimo střed došlápne vedle něj. Vedle míče došlápne i tehdy, kdyby ji pracovní noha měla překřížit.
  const support = (f, work, p, z) => {
    const st = stance(mat, f);
    const crossed = f === 'right' ? work.x >= st.x - wid : work.x <= st.x + wid;
    return crossed || (!single && !atHome(z)) ? foot({ x: p.x + sgn(f) * R * 2.3, y: p.y + R * 0.35 }, 'stand') : foot(st, 'stand');
  };
  const mk = (key, text, dur, z, f, contact) => {
    const p = spot(mat, z); const w = touching(mat, f, p, contact);
    return { key, text, dur, ball: round(p), zone: z, active: f, noTouch: false, feet: { [f]: foot(w, 'touch', contact), [other(f)]: support(other(f), w, p, z) } };
  };
  const steps = [];
  pattern.forEach((z, i) => {
    const sd = sides[i]; const from = spot(mat, pattern[(i - 1 + n) % n]); const p = spot(mat, z);
    if (single) {
      const f = drill.foot;
      if (sd === 'home') steps.push(mk('lead-drag', `${name(f)} noha: podrážkou přitáhni míč k sobě.`, 1, z, f, 'sole'));
      else steps.push(mk('lead-push', `${name(f)} noha: vnější stranou vytlač míč ${dirWord(from, p)}.`, 1, z, f, 'outside'));
      return;
    }
    if (sd !== 'home') { steps.push(mk('lead-receive', `${name(sd)} noha: zastav míč podrážkou.`, 1, z, sd, 'sole')); return; }
    const f = sidedBefore(i); const next = sidedAfter(i);
    if (next === f) { steps.push(mk('lead-drag', `${name(f)} noha: podrážkou přitáhni míč k sobě.`, 1, z, f, 'sole')); return; }
    steps.push(mk('lead-drag', `${name(f)} noha: podrážkou přitáhni míč k sobě.`, 0.5, z, f, 'sole'));
    steps.push(mk('lead-send', `${name(f)} noha: vnitřní stranou pošli míč k ${next === 'left' ? 'levé' : 'pravé'} noze.`, 0.5, z, f, 'inside'));
  });
  // Ukázka nezačíná přitažením míče, který už leží uprostřed: první je krok, který ho pošle pryč.
  if (steps[0].key === 'lead-drag') steps.push(steps.shift());
  // opěrná noha, která se oproti minulému kroku přesunula, se kreslí jako pohybující se
  steps.forEach((st, i) => {
    const prev = steps[(i - 1 + steps.length) % steps.length]; const o = other(st.active);
    if (Math.hypot(st.feet[o].x - prev.feet[o].x, st.feet[o].y - prev.feet[o].y) > 0.5) st.feet[o].state = 'move';
  });
  return steps;
}

/**
 * Vedení míče po číslech: míč jde ze zóny na zónu a část boty plyne ze směru pohybu vůči pracovní noze:
 * dopředu nárt, k sobě nebo dozadu podrážka, do strany ven vnější strana, dovnitř vnitřní strana.
 * Cvik si může část boty přepsat polem footworkContacts ({ forward, home }).
 * Pracovní noha: zadaná; u cviku na obě nohy noha na straně cíle, jinak ta, která míč právě má. Cvik na obě nohy,
 * který jde jen středem (dopředu a zpět), střídá nohy po opakováních.
 * Opěrná noha stojí v základním postoji; u cviků, kde míč objíždí podložku (travel), jde hráč s míčem a došlapuje vedle něj.
 * Vrací null, když cvik na jednu nohu vede na opačnou stranu nebo když se nohy nevejdou do kresby či by se zkřížily.
 */
function route(drill, mat, pattern, hand) {
  const n = pattern.length;
  if (n < 2) return null;
  const home = spot(mat, 1);
  const atHome = (z) => Math.hypot(spot(mat, z).x - home.x, spot(mat, z).y - home.y) < 0.5;
  const single = drill.foot === 'left' || drill.foot === 'right';
  const side = pattern.map((z) => sideOf(mat, z));
  if (single && side.some((sd) => sd && sd !== drill.foot)) return null;
  const own = drill.footworkContacts || {};
  const { R, len, wid } = geom(mat);
  const [W, H] = mat.viewBox;
  const name = (f) => (f === 'left' ? 'Levá' : 'Pravá');
  const build = (start) => {
    let cur = single ? drill.foot : start;
    const steps = [];
    for (let i = 0; i < n; i++) {
      const z = pattern[i]; const a = spot(mat, pattern[(i - 1 + n) % n]); const p = spot(mat, z);
      const f = single ? drill.foot : (side[i] || side[(i - 1 + n) % n] || cur);
      cur = f;
      const dx = p.x - a.x; const dy = p.y - a.y; const toHome = atHome(z);
      const kind = dy > 0 && dy >= 0.4 * Math.abs(dx) ? 'back' : dy < 0 && Math.abs(dx) < 0.4 * -dy ? 'forward' : dx * sgn(f) > 0 ? 'out' : 'in';
      const contact = (toHome && own.home) || (kind === 'forward' && own.forward) || { back: 'sole', forward: 'laces', out: 'outside', in: 'inside' }[kind];
      const text = contact === 'sole' ? (toHome ? 'podrážkou přitáhni míč k sobě.' : kind === 'forward' ? 'podrážkou odval míč dopředu.' : kind === 'back' ? 'podrážkou stáhni míč dozadu.' : `podrážkou odval míč ${dirWord(a, p)}.`)
        : contact === 'laces' ? 'nártem tlač míč dopředu.'
        : contact === 'inside' ? (toHome ? 'vnitřní stranou vrať míč na střed.' : `vnitřní stranou pošli míč ${dirWord(a, p)}.`)
        : `vnější stranou vytlač míč ${dirWord(a, p)}.`;
      const w = touching(mat, f, p, contact); const o = other(f);
      let sup = drill.travel ? { x: p.x + sgn(o) * R * 2.3, y: p.y + R * 0.35 } : stance(mat, o);
      // opěrná noha nesmí pracovní nohu překřížit ani pod ní ležet: v tom případě došlápne těsně vedle ní
      if (sgn(o) * (sup.x - w.x) < wid + 1.5) sup = { x: w.x + sgn(o) * (wid + 1.5), y: drill.travel ? sup.y : Math.min(sup.y, Math.max(w.y, p.y + R * 0.35)) };
      steps.push({ key: `route-${kind}`, text: `${name(f)} noha: ${text}`, dur: 1, ball: round(p), zone: z, active: f, noTouch: false,
        feet: { [f]: foot(w, 'touch', contact), [o]: foot(sup, 'stand') } });
    }
    if (atHome(pattern[0])) steps.push(steps.shift()); // ukázka nezačíná návratem míče, který už leží uprostřed
    return steps;
  };
  const first = hand === 'left' ? 'left' : 'right';
  const steps = !single && !side.some(Boolean) ? [...build(first), ...build(other(first))] : build(first);
  for (let i = 0; i < steps.length; i++) {
    const st = steps[i]; const prev = steps[(i - 1 + steps.length) % steps.length]; const o = other(st.active);
    if (Math.hypot(st.feet[o].x - prev.feet[o].x, st.feet[o].y - prev.feet[o].y) > 0.5) st.feet[o].state = 'move';
    if (st.feet.left.x >= st.feet.right.x) return null;
    for (const f of [st.feet.left, st.feet.right]) if (f.y + len / 2 > H + 15 || f.y - len / 2 < -6 || f.x < -8 || f.x > W + 8) return null; // kresba má dole 15 jednotek místa
  }
  return steps;
}

export const TECHNIQUES = {
  'sole-tap': { name: 'Dotyky podrážkou', build: soleTap },
  'inside-pass': { name: 'Přihrávky mezi chodidly', build: insidePass },
  stepover: { name: 'Přešlapování', build: stepover },
  lead: { name: 'Vedení míče', build: lead },
  route: { name: 'Vedení míče po číslech', build: route },
};

/**
 * Kroky práce nohou pro cvik na dané podložce, nebo null (cvik techniku nemá, nejde o cvik s míčem, nebo vzor na podložce nesedí).
 * pattern = skutečný vzor zón cviku na této podložce (patternFor), hand = silnější noha hráče ('left' | 'right').
 */
export function footworkFor(drill, mat, pattern, hand = 'right') {
  const t = drill && TECHNIQUES[drill.footwork];
  if (!t || (drill.type && drill.type !== 'ball') || !pattern || !pattern.length) return null;
  const steps = t.build(drill, mat, pattern, hand);
  if (!steps || !steps.length) return null;
  return { technique: drill.footwork, name: t.name, beats: steps.reduce((a, s) => a + s.dur, 0), steps };
}

/**
 * Který krok běží v čase tMs od začátku průchodu (kroky se opakují dokola); beatMs = délka jednoho úderu.
 * Počítá se v úderech s malou tolerancí, aby čas přesně na hranici kroku (krokování) patřil už dalšímu kroku
 * i při neceločíselné délce úderu.
 */
export function stepAt(fw, tMs, beatMs) {
  const pos = Math.max(0, tMs) / beatMs + 1e-7;
  const lap = Math.floor(pos / fw.beats);
  const rest = pos - lap * fw.beats;
  let before = 0;
  for (let i = 0; i < fw.steps.length; i++) {
    const after = before + fw.steps[i].dur;
    if (rest < after || i === fw.steps.length - 1) return { index: i, lap, serial: lap * fw.steps.length + i, start: (lap * fw.beats + before) * beatMs, end: (lap * fw.beats + after) * beatMs };
    before = after;
  }
  return null;
}

/**
 * Časování ukázky v přehrávači. beat = délka úderu v ukázce (ms), beats = úderů na jedno opakování vzoru.
 * Běžná ukázka: dva průchody, každý celé číslo opakování a nejméně minMs. Pomalá ukázka: jediný průchod dlouhý slowMs;
 * s wholeCycle (práce nohou) se prodlouží tak, aby se do něj vešlo celé opakování a žádný krok nechyběl.
 */
export function demoPlan({ beat, beats, slow = false, wholeCycle = false, minMs = 6000, slowMs = 12000 }) {
  const cyc = beats * beat;
  const passMs = slow ? (wholeCycle ? Math.max(slowMs, cyc) : slowMs) : Math.max(minMs, Math.ceil(minMs / cyc) * cyc);
  const passes = slow ? 1 : 2;
  return { bm: beat, cyc, passMs, passes, pvMs: passMs * passes };
}

/** Krokování: čas začátku dalšího kroku; za koncem ukázky (limitMs) se začne znovu od začátku posledního průchodu (fromMs). */
export function nextStepTime(fw, tMs, beatMs, limitMs = Infinity, fromMs = 0) {
  const end = stepAt(fw, tMs, beatMs).end;
  return end >= limitMs - 1e-6 ? fromMs : end;
}

/**
 * Krokování ukázky ovladačem (televize): index sousedního kroku dokola, z prvního zpět na poslední a z posledního na první.
 * cur = právě ukázaný krok (-1 = ještě žádný: vpřed začne prvním, vzad posledním), n = počet kroků, dir = +1 / -1.
 */
export function stepNeighbor(cur, n, dir) {
  if (!(n > 0)) return 0;
  const from = cur < 0 ? (dir > 0 ? -1 : 0) : cur % n;
  return (((from + dir) % n) + n) % n;
}

/** Začátek kroku s daným indexem uvnitř jednoho opakování vzoru (ms); kroky mají různé délky (dur v úderech). */
export function stepStart(fw, index, beatMs) {
  let beats = 0;
  for (let i = 0; i < index && i < fw.steps.length; i++) beats += fw.steps[i].dur;
  return beats * beatMs;
}
