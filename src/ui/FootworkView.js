// FootworkView: vrstva nad podložkou (uvnitř SVG z MatView), která v ukázce před cvikem kreslí obě chodidla a míč.
// Levá noha modrá s L, pravá žlutá s P. Stojící noha je ztlumená a leží na zemi, pohybující se noha je zvednutá, svítí
// a táhne za sebou čárkovanou dráhu. Místo dotyku s míčem je na botě vyznačené bílým terčem; u přešlapu má míč
// kolem sebe čárkovaný kruh "bez dotyku". Kroky počítá src/domain/footwork.js.
import { ballInner } from './BallSvg.js';
import { BOOT } from './MatView.js';
import { geom, FOOT_COLORS, FOOT_LETTERS, CONTACT_POINTS } from '../domain/footwork.js';

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}, parent) => {
  const e = document.createElementNS(NS, tag);
  Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v));
  if (parent) parent.appendChild(e);
  return e;
};
const EASE = 'cubic-bezier(.3,.7,.2,1)';

/** Hladká křivka přes body (Catmull-Rom převedený na Bézierovy oblouky). */
export function smoothPath(pts) {
  if (pts.length < 2) return '';
  let d = `M${pts[0].x},${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i]; const p1 = pts[i]; const p2 = pts[i + 1]; const p3 = pts[i + 2] || p2;
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += ` C${c1.x.toFixed(2)},${c1.y.toFixed(2)} ${c2.x.toFixed(2)},${c2.y.toFixed(2)} ${p2.x},${p2.y}`;
  }
  return d;
}

export function createFootworkView(svg, mat) {
  const { R, k } = geom(mat);
  const root = s('g', { opacity: 0, 'pointer-events': 'none', 'data-footwork': '' }, svg);

  // dráha pohybující se nohy (čárkovaně, se šipkou na konci)
  const trail = s('path', { fill: 'none', 'stroke-width': 1, 'stroke-dasharray': '2.4 1.9', 'stroke-linecap': 'round', opacity: 0 }, root);
  const trailHead = s('polygon', { points: '0,0 -3.4,-1.9 -3.4,1.9', opacity: 0 }, root);
  // přešlap: kruh kolem míče, do kterého noha nesmí
  const halo = s('circle', { r: R * 1.28, fill: 'none', stroke: '#fff', 'stroke-width': 0.7, 'stroke-dasharray': '1.6 1.6', opacity: 0 }, root);
  const ball = s('g', {}, root);
  s('g', {}, ball).innerHTML = ballInner(R);
  const pulse = s('circle', { r: R * 0.5, fill: 'none', stroke: '#fff', 'stroke-width': 0.9, opacity: 0 }, root);

  const mkFoot = (side) => {
    const color = FOOT_COLORS[side]; const mirror = side === 'right' ? -1 : 1;
    const g = s('g', { 'data-foot': side }, root);       // poloha (translate)
    const lift = s('g', {}, g);                          // zvednutí (scale) a stín
    const shadow = s('ellipse', { cx: 0.8 * k, cy: 1.6 * k, rx: 5 * k, ry: 11 * k, fill: '#000', opacity: 0 }, lift);
    const boot = s('g', { transform: `scale(${k * mirror} ${k})` }, lift);
    const body = s('path', { d: BOOT, fill: color, stroke: '#0a1418', 'stroke-width': 0.9, 'stroke-linejoin': 'round' }, boot);
    [-4.2, -2.2, -0.2].forEach((y) => s('line', { x1: -2.2, y1: y, x2: 2.5, y2: y, stroke: '#0a1418', 'stroke-width': 0.6, 'stroke-linecap': 'round', opacity: 0.55 }, boot));
    // písmeno se nezrcadlí; tmavé na světlé botě
    const tx = s('text', { x: 0, y: 8.3 * k, 'text-anchor': 'middle', 'font-size': 7.4 * k, 'font-weight': 800, 'font-family': 'Inter, sans-serif', fill: '#06202c' }, lift);
    tx.textContent = FOOT_LETTERS[side];
    // terče pro jednotlivé části boty (svítí jen ta, která se právě dotýká míče)
    const marks = {};
    Object.entries(CONTACT_POINTS).forEach(([name, p]) => {
      const m = s('g', { transform: `translate(${p.x * k * mirror} ${p.y * k})`, opacity: 0, 'data-contact': name }, lift);
      s('circle', { r: 2.5 * k, fill: '#fff', stroke: '#0a1418', 'stroke-width': 0.5 * k }, m);
      s('circle', { r: 1.1 * k, fill: '#0e513c' }, m);
      marks[name] = m;
    });
    return { g, lift, shadow, body, marks, color, pos: null };
  };
  const feet = { left: mkFoot('left'), right: mkFoot('right') };
  let ballPos = null;
  let shown = false;

  const tr = (p) => `translate(${p.x}px, ${p.y}px) rotate(${p.rot || 0}deg)`;
  const moveTo = (el, p, ms) => { el.style.transition = ms ? `transform ${ms}ms ${EASE}` : 'none'; el.style.transform = tr(p); };

  const api = {
    el: root,
    /** Přejde do kroku: nohy a míč doputují na místo za ms milisekund (při prvním zobrazení hned). */
    show(step, ms = 300) {
      const dur = shown ? Math.max(0, ms) : 0;
      root.setAttribute('opacity', 1);
      // míč
      if (!ballPos || ballPos.x !== step.ball.x || ballPos.y !== step.ball.y || !shown) moveTo(ball, step.ball, dur);
      ballPos = { ...step.ball };
      halo.setAttribute('cx', step.ball.x); halo.setAttribute('cy', step.ball.y);
      halo.style.transition = 'opacity .2s'; halo.setAttribute('opacity', step.noTouch ? 0.9 : 0);
      let trailFor = null;
      for (const side of ['left', 'right']) {
        const f = feet[side]; const to = step.feet[side]; if (!to) continue;
        const from = f.pos; const up = to.state !== 'stand';
        const far = from ? Math.hypot(to.x - from.x, to.y - from.y) : 0;
        // stojící noha: ztlumená, na zemi; pohybující se: zvednutá, svítí vlastní barvou
        f.g.style.transition = `transform ${dur}ms ${EASE}, opacity .2s`;
        f.g.setAttribute('opacity', up ? 1 : 0.72);
        f.lift.style.transition = `transform ${Math.min(220, dur || 220)}ms ease-out`;
        f.lift.style.transform = `scale(${up ? 1.1 : 1})`;
        f.lift.style.filter = up ? `drop-shadow(0 0 1.6px ${f.color})` : '';
        f.shadow.setAttribute('opacity', up ? 0.35 : 0);
        f.body.setAttribute('stroke', up ? '#fff' : '#0a1418');
        f.g.style.transform = tr(to);
        const path = to.via && to.via.length ? [...to.via, to] : null;
        const arc = path ? Math.max(0, ms) : 0; // oblouk se přehraje i v prvním kroku ukázky (má vlastní výchozí bod)
        if (path && arc && f.g.animate) { // oblouk (přešlap): noha projde všemi body dráhy
          f.g.animate(path.map((p, i) => ({ transform: tr(p), offset: i / (path.length - 1) })), { duration: arc, easing: 'ease-in-out' });
        }
        // terč dotyku se rozsvítí, až noha dorazí k míči
        Object.entries(f.marks).forEach(([name, m]) => {
          const on = to.state === 'touch' && to.contact === name;
          m.style.transition = on ? `opacity .12s linear ${Math.round(dur * 0.7)}ms` : 'none';
          m.setAttribute('opacity', on ? 1 : 0);
        });
        if (to.state === 'move' && (path || far > R * 0.8)) trailFor = { f, pts: path || [from, to] };
        f.pos = { x: to.x, y: to.y };
      }
      // dráha: kudy noha jde
      if (trailFor && trailFor.pts[0]) {
        const pts = trailFor.pts; const a = pts[pts.length - 2]; const b = pts[pts.length - 1];
        trail.setAttribute('d', smoothPath(pts)); trail.setAttribute('stroke', trailFor.f.color); trail.setAttribute('opacity', 0.95);
        trailHead.setAttribute('fill', trailFor.f.color); trailHead.setAttribute('opacity', 0.95);
        // šipka leží v půli posledního úseku dráhy, aby ji nezakryla došlápnutá noha
        trailHead.setAttribute('transform', `translate(${(a.x + b.x) / 2} ${(a.y + b.y) / 2}) rotate(${(Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI})`);
      } else { trail.setAttribute('opacity', 0); trailHead.setAttribute('opacity', 0); }
      // dotyk: kruh na míči se rozšíří a zmizí
      const touch = ['left', 'right'].some((sd) => step.feet[sd] && step.feet[sd].state === 'touch');
      if (touch && pulse.animate) {
        pulse.setAttribute('cx', step.ball.x); pulse.setAttribute('cy', step.ball.y);
        pulse.style.transformOrigin = `${step.ball.x}px ${step.ball.y}px`;
        pulse.animate([{ opacity: 0.95, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(2.6)' }], { duration: 380, delay: Math.round(dur * 0.7), easing: 'ease-out' });
      }
      shown = true;
    },
    /** Schová vrstvu a zapomene polohy (další ukázka začne bez dojíždění). */
    hide() {
      root.setAttribute('opacity', 0); shown = false; ballPos = null;
      feet.left.pos = feet.right.pos = null;
      trail.setAttribute('opacity', 0); trailHead.setAttribute('opacity', 0); halo.setAttribute('opacity', 0);
    },
    isShown: () => shown,
    /** Stav pro kontrolu v testech a v prohlížeči. */
    state: () => ({ shown, ball: ballPos && { ...ballPos }, left: feet.left.pos && { ...feet.left.pos }, right: feet.right.pos && { ...feet.right.pos } }),
  };
  return api;
}
