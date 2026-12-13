import { h, btn, u, icon, jerseyEl } from '../ui/dom.js';
import { settings } from '../storage/index.js';
import { buildStart } from '../cast/protocol.js';
import { castSend, castState, onCastChange, onCastMessage, setCastActive } from '../cast/sender.js';

// Ovladač tréninku na tabletu při castování: trénink běží na televizi, tady se jen řídí (pauza, pomalá ukázka, konec).
// Výsledek se počítá a ukládá tady, televize jen ohlásí, kolik cviků se stihlo.
const PHASES = { preview: 'Ukázka', countdown: 'Připrav se', play: 'Hraj!', rest: 'Odpočinek' };
const NO_REPLY_MS = 10000; // televize se po spuštění neozvala
const STOP_WAIT_MS = 3000; // po „Ukončit“ se na potvrzení z televize nečeká déle

export default function castRemote({ profile, workout, mat, tempoMul = 1 }, { go, onBack }) {
  const el = h('section', 'screen');
  el.style.gap = u(1.8);
  let st = { idx: 0, total: workout.length, name: workout[0].name, phase: 'preview', paused: false, done: 0 };
  let started = false; // přišel už první stav z televize
  let closed = false;
  let lost = null;     // překryv „spojení přerušeno“

  const where = h('div', 'eyebrow');
  const counter = h('div', 'eyebrow');
  const title = h('div', 'title'); title.style.cssText += `;font-size:${u(4.6)};text-align:center`;
  const status = h('div', 'muted'); status.style.fontSize = u(2.2);
  const segs = h('div', 'flex'); segs.style.gap = u(0.7);
  const segEls = workout.map(() => { const s = h('div', ''); s.style.cssText = `width:${u(Math.min(6, 40 / workout.length))};height:${u(0.9)};border-radius:99px;background:rgba(255,255,255,.12)`; segs.append(s); return s; });

  const pause = btn('', 'btn-primary', () => castSend({ type: st.paused ? 'resume' : 'pause' }), { auto: true });
  pause.style.cssText += `;font-size:${u(3)};min-width:${u(26)};min-height:${u(8)}`;
  const slow = btn('Ukázat pomalu', 'btn', () => castSend({ type: 'slow' }));
  const stop = btn(`${icon('stop')}Ukončit`, 'btn', () => askStop());
  const row = h('div', 'flex'); row.style.gap = u(2); row.append(slow, stop);

  function paint() {
    const dev = castState().device;
    where.textContent = dev ? `Běží na televizi · ${dev}` : 'Běží na televizi';
    counter.textContent = `Cvik ${Math.min(st.idx + 1, st.total)} z ${st.total}`;
    title.textContent = st.name;
    status.textContent = !started ? 'Spouštím na televizi…' : st.paused ? 'Pauza' : (PHASES[st.phase] || '');
    pause.innerHTML = st.paused ? `${icon('play')}Pokračovat` : `${icon('pause')}Pauza`;
    slow.disabled = !started || st.paused || st.phase !== 'preview';
    slow.style.opacity = slow.disabled ? '.4' : '1';
    segEls.forEach((s, i) => { s.style.background = i < st.done ? 'var(--c-sun)' : i === st.idx ? 'rgba(255,255,255,.45)' : 'rgba(255,255,255,.12)'; });
  }

  const offs = [];
  function close() { if (closed) return false; closed = true; offs.forEach((off) => off()); clearTimeout(noReply); clearTimeout(stopTimer); setCastActive(false); return true; }
  /** Konec: výsledek s tím, co se opravdu odcvičilo. */
  function toResult(done, aborted) { if (close()) go('result', { profile, workout, done, aborted, mat }, { replace: true }); }

  let stopTimer = null;
  function askStop() {
    castSend({ type: 'stop' });
    status.textContent = 'Ukončuji…';
    clearTimeout(stopTimer);
    stopTimer = setTimeout(() => toResult(st.done, true), STOP_WAIT_MS); // televize neodpověděla: uloží se poslední známý stav
  }

  offs.push(onCastMessage((m) => {
    if (closed) return;
    if (m.type === 'state') { started = true; clearTimeout(noReply); st = { ...st, ...m }; paint(); }
    else if (m.type === 'finished') toResult(Math.max(0, Math.min(workout.length, m.done | 0)), !!m.aborted);
  }));
  offs.push(onCastChange(() => {
    if (closed) return;
    if (!el.isConnected) return close(); // obrazovku nahradila jiná (např. systémové Zpět)
    const on = castState().connected;
    if (on && lost) { lost.remove(); lost = null; paint(); }
    else if (!on && !lost) {
      lost = h('div', 'absolute inset-0 flex flex-col items-center justify-center gap-6');
      lost.style.cssText += ';background:rgba(0,0,0,.88);z-index:10;text-align:center';
      const t1 = h('div', 'title', 'Spojení s televizí se přerušilo'); t1.style.fontSize = u(3.6);
      const t2 = h('div', 'muted', st.done ? `Odcvičeno ${st.done} z ${st.total} cviků.` : 'Zatím nebyl dokončen žádný cvik.'); t2.style.fontSize = u(2.1);
      const save = btn(st.done ? 'Uložit odcvičené' : 'Zpět', 'btn-primary', () => toResult(st.done, true));
      lost.append(t1, t2, save); el.appendChild(lost); save.focus();
    }
  }));

  const noReply = setTimeout(() => { if (!started && !closed) status.textContent = 'Televize neodpovídá. Zkus spojení ukončit a navázat znovu.'; }, NO_REPLY_MS);
  onBack(askStop);
  setCastActive(true);
  (async () => {
    let s = {};
    try { s = await settings.load(); } catch (e) { /* bez nastavení platí výchozí hlasitosti televize */ }
    if (!closed) castSend(buildStart({ profile, workout, mat, tempoMul }, s));
  })();

  el.append(jerseyEl(profile, 7), where, counter, title, segs, status, pause, row);
  paint();
  return el;
}
