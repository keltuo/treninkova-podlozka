import { focusInitial, onBack } from './focus.js';
import { setAwake } from './wake.js';

const screens = {};
const stack = [];
const awake = new Set(); // obrazovky, na kterých nesmí zhasnout displej (trénink, rozcvička); zápas si to řídí sám
export const register = (name, fn, opts = {}) => { screens[name] = fn; if (opts.awake) awake.add(name); };

/** Vrátí kontejner aplikace i stránku na začátek, svisle i vodorovně. */
export function resetScroll(app = document.getElementById('app')) {
  [app, document.documentElement, document.body].forEach((n) => { if (n) { n.scrollTop = 0; n.scrollLeft = 0; } });
}
// Pojistka pro prohlížeče bez overflow: clip: po otočení zařízení nesmí zůstat obrazovka posunutá do strany.
if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('resize', () => resetScroll());

export function go(name, params = {}, { replace = false } = {}) {
  const app = document.getElementById('app');
  const screen = screens[name];
  if (!screen) throw new Error(`Neznámá obrazovka: ${name}`);
  if (replace) stack.pop();
  stack.push({ name, params });
  setAwake(awake.has(name));
  app.replaceChildren();
  resetScroll(app); // po dlouhé obrazovce (formulář) nenechat zbytkový posun
  onBack(back); // výchozí Back = zpět; obrazovka může přepsat přes api.onBack
  const el = screen(params, { go, back, onBack });
  app.appendChild(el);
  focusInitial(el);
  setTimeout(() => { if (el.isConnected) el.classList.add('settled'); }, 1300);
}

export function back() {
  if (stack.length < 2) return false;
  stack.pop();
  const prev = stack.pop();
  go(prev.name, prev.params);
  return true;
}
export const canGoBack = () => stack.length > 1;
