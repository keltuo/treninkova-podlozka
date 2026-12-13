import { h, u, icon } from '../ui/dom.js';
import { versionLabel } from '../core/version.js';

// Televize při castování, když zrovna neběží trénink: čeká na pokyn z tabletu.
export default function castIdle({ note = '' } = {}) {
  const el = h('section', 'screen');
  el.style.gap = u(2);
  const badge = h('div', '', icon('cast'));
  badge.style.cssText = `font-size:${u(7)};color:var(--c-sun);filter:drop-shadow(0 0 ${u(1.6)} rgba(var(--acc-rgb),.55))`;
  const ttl = h('div', 'title', 'Tréninková podložka'); ttl.style.fontSize = u(5.6);
  const txt = h('div', 'muted'); txt.style.fontSize = u(2.6);
  txt.textContent = note || 'Vyber na tabletu trénink a spusť ho. Poběží tady.';
  const ver = h('div', 'eyebrow'); ver.textContent = versionLabel();
  ver.style.cssText = `position:absolute;bottom:${u(2.4)};left:0;right:0;text-align:center;opacity:.6`;
  el.append(badge, ttl, txt, ver);
  return el;
}
