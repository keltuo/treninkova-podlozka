import { h, btn, u, icon } from '../ui/dom.js';
import { Capacitor } from '@capacitor/core';
import { storage } from '../storage/index.js';
import { listProfiles } from '../domain/profiles.js';
import { allDrills } from '../domain/trainer.js';
import { weekReport, weekStart, lastClosedWeek, addDays, fmtWeek, fmtDuration, reportFileName } from '../domain/report.js';
import { drawReport, REPORT_W, REPORT_H } from '../ui/reportImage.js';
import { saveCanvasPng } from '../core/files.js';
import { panel, row, seg } from './parent.js';

// Týdenní report pro trenéra (Rodiče → Report): rodič vybere hráče a týden, vidí náhled a obrázek sám pošle nebo uloží.
// Nic se neodesílá samo a na obrázku jsou jen součty vybraného hráče.
export default function report(_params, { go, back }) {
  const el = h('section', 'screen');
  el.style.cssText += `;justify-content:flex-start;align-items:stretch;gap:${u(1.6)};overflow-y:auto`;
  const head = h('div', 'flex items-center'); head.style.gap = u(2);
  const bk = btn(`${icon('back')}Zpět`, 'btn', () => back());
  bk.style.cssText += `;min-height:${u(5)};min-width:0;font-size:${u(1.8)};padding:0 ${u(2.2)}`;
  const ttl = h('div', 'title', 'Týdenní report pro trenéra'); ttl.style.fontSize = u(3.4);
  head.append(bk, ttl);
  const body = h('div', 'flex'); body.style.cssText += `;gap:${u(2.4)};align-items:flex-start;flex:1;min-height:0`;
  el.append(head, body);

  (async () => {
    const profiles = (await listProfiles()).filter((p) => !p.isGuest);
    if (!profiles.length) {
      const none = h('div', 'muted', 'Zatím tu není žádný hráč, o kterém by šel report vytvořit.'); none.style.fontSize = u(2.2);
      body.append(none); return;
    }
    const history = await storage.list('history');
    const names = Object.fromEntries(allDrills().map((d) => [d.id, d.name]));
    const now = Date.now();
    const newest = weekStart(now);                       // právě běžící týden (jde vybrat, ale není uzavřený)
    const state = { pid: profiles[0].id, start: lastClosedWeek(now), named: true };

    const canvas = document.createElement('canvas');
    canvas.style.cssText = `height:min(${u(42)},74vh);aspect-ratio:${REPORT_W}/${REPORT_H};border-radius:${u(1.4)};border:1px solid var(--line);flex:none;background:#07130E`;
    canvas.setAttribute('aria-label', 'Náhled reportu');

    const side = h('div', 'flex flex-col'); side.style.cssText += `;gap:${u(1.6)};flex:1;min-width:0;max-width:${u(52)}`;
    const pWho = panel('Hráč');
    if (profiles.length > 1) pWho.append(seg(profiles.map((p) => [p.id, p.name]), state.pid, (v) => { state.pid = v; paint(); }, Math.min(3, profiles.length)));
    pWho.append(row('Jméno na reportu', seg([[true, 'Se jménem'], [false, 'Bez jména']], true, (v) => { state.named = v; paint(); })));

    const pWeek = panel('Týden');
    const nav = h('div', 'flex items-center'); nav.style.gap = u(1.2);
    const prev = btn('◀', 'btn', () => { state.start = addDays(state.start, -7); paint(); });
    const next = btn('▶', 'btn', () => { if (state.start < newest) { state.start = addDays(state.start, 7); paint(); } });
    [prev, next].forEach((b) => { b.style.cssText += `;min-width:${u(6)};min-height:${u(5)};font-size:${u(2)};padding:0`; });
    prev.setAttribute('aria-label', 'Předchozí týden'); next.setAttribute('aria-label', 'Další týden');
    const wk = h('div', ''); wk.style.cssText = `flex:1;text-align:center;font-weight:800;font-size:${u(2.1)}`;
    nav.append(prev, wk, next);
    const wkNote = h('div', 'muted'); wkNote.style.fontSize = u(1.5);
    pWeek.append(nav, wkNote);

    const pSend = panel('Odeslání');
    const native = Capacitor.isNativePlatform();
    const msg = h('div', 'muted', native ? 'Obrázek si pošlete sami, kam chcete. Aplikace nic neodesílá.' : 'Obrázek se uloží do stažených souborů. Aplikace nic neodesílá.');
    msg.style.fontSize = u(1.5);
    const send = btn(native ? 'Sdílet obrázek' : 'Stáhnout obrázek', 'btn-primary', async () => {
      const p = profiles.find((x) => x.id === state.pid);
      try {
        const how = await saveCanvasPng(reportFileName(state.named ? p.name : '', state.start), canvas);
        msg.style.color = 'var(--c-sun)';
        msg.textContent = how === 'shared' ? 'Předáno ke sdílení.' : how === 'cancelled' ? 'Sdílení zrušeno, nic se neodeslalo.' : 'Obrázek je uložený ve stažených souborech.';
      } catch (e) { msg.style.color = '#FF6B6B'; msg.textContent = 'Obrázek se nepodařilo uložit.'; }
    }, { auto: true });
    send.style.cssText += `;min-height:${u(6)};font-size:${u(2.1)}`;
    pSend.append(send, msg);
    side.append(pWho, pWeek, pSend);
    body.append(side, canvas);

    function paint() {
      const p = profiles.find((x) => x.id === state.pid);
      const r = weekReport(history, p.id, state.start, (id) => names[id] || 'Cvik');
      drawReport(canvas, r, state.named ? p.name : '');
      wk.textContent = fmtWeek(r);
      next.disabled = state.start >= newest; next.style.opacity = next.disabled ? '.35' : '1';
      wkNote.textContent = state.start >= newest ? 'Tento týden ještě běží, čísla se mohou změnit.'
        : r.sessions ? `${r.sessions}× trénink, ${fmtDuration(r.seconds)}.` : 'V tomto týdnu není žádný trénink.';
    }
    paint();
    // písmo aplikace se může donačíst až po prvním vykreslení; pak se obrázek překreslí, ať má správné řezy
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (el.isConnected) paint(); });
    send.focus();
  })();
  return el;
}
