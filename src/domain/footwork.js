// Práce nohou v ukázce před cvikem: z cviku, podložky a silnější nohy spočítá kroky pro obě chodidla a míč.
// Čistý výpočet bez DOM (kreslí ho src/ui/FootworkView.js). Souřadnice jsou v jednotkách podložky (viewBox), pohled hráče shora:
// hráč stojí dole za míčem, nahoře je "dopředu". Cvik si techniku volí polem "footwork" v drills.json;
// když technika na dané podložce nebo vzoru nesedí, vrací se null a přehrávač nechá dosavadní ukázku.

export const FOOT_COLORS = { left: '#58cfff', right: '#ffcf54' }; // levá modrá (L), pravá žlutá (P)
export const FOOT_LETTERS = { left: 'L', right: 'P' };

// Místo dotyku na kopačce v jednotkách obrysu boty (levá noha, špička nahoru, vnitřní strana vpravo); pravá noha je zrcadlově.
export const CONTACT_POINTS = { sole: { x: 0.2, y: -6.5 }, inside: { x: 4.3, y: -2 }, outside: { x: -4.5, y: -2.5 } };
export const CONTACT_NAMES = { sole: 'podrážka', inside: 'vnitřní strana', outside: 'vnější strana' };

const BOOT_LEN = 22.5; // délka obrysu kopačky v jeho vlastních jednotkách
const sgn = (foot) => (foot === 'left' ? -1 : 1);
const other = (foot) => (foot === 'left' ? 'right' : 'left');

/** Rozměry pro kreslení: R = poloměr živého míče, k = měřítko obrysu kopačky, len/wid = délka a šířka kopačky. */
export function geom(mat) {
  const R = mat.ball.r * 1.17;
  const k = (R * 2.4) / BOOT_LEN; // dětská kopačka je o něco delší než průměr míče
  return { R, k, len: BOOT_LEN * k, wid: 9.6 * k };
}

/** Kde na podložce leží míč v zóně (stejné pravidlo jako MatView: střed čísla, jinak ballAt, zóna 1 = tištěný míč, jinak střed zóny). */
export function spot(mat, id) {
  const [W, H] = mat.viewBox;
  const b = (mat.badges || []).find((x) => x.zone === id);
  if (b) return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  const z = (mat.zones || []).find((x) => x.id === id);
  if (z && z.ballAt) return { x: z.ballAt.x, y: z.ballAt.y };
  if (id === 1 || !z) return { x: mat.ball.x, y: mat.ball.y };
  return { x: ((z.x + z.w / 2) / 100) * W, y: ((z.y + z.h / 2) / 100) * H };
}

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
  // vnitřní strana: míč leží mezi chodidly; vnější strana: míč je na vnější straně nohy
  const out = contact === 'outside' ? -1 : 1;
  return { x: p.x + sgn(f) * out * (R * 0.95 + Math.abs(c.x) * k), y: p.y - c.y * k };
}

// ---- techniky ----
// Každá vrací kroky jednoho opakování vzoru. Krok: { key, text, dur (v úderech cviku), ball, zone, active, noTouch, feet: { left, right } }.
// Chodidlo: { x, y, state: 'stand' | 'move' | 'touch', contact: null | 'sole' | 'inside' | 'outside', via?: body oblouku (mohou mít rot = natočení boty ve stupních) }.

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

export const TECHNIQUES = {
  'sole-tap': { name: 'Dotyky podrážkou', build: soleTap },
  'inside-pass': { name: 'Přihrávky mezi chodidly', build: insidePass },
  stepover: { name: 'Přešlapování', build: stepover },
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
