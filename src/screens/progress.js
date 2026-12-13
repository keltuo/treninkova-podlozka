import { h, btn, u, icon } from '../ui/dom.js';
import { getProfile, listHistory } from '../domain/profiles.js';
import { allDrills } from '../domain/trainer.js';
import { applyTheme, getTeam } from '../ui/theme.js';
import { monthReport, monthStart, addMonths, fmtMonth, fmtMonthDelta, fmtDuration, pluralSessions, DAY_LABELS } from '../domain/report.js';

// Můj pokrok (z karty Tento týden): měsíc v kalendáři, součty a detail vybraného dne.
// Počítají se tréninky z historie; zápasy a výzvy dne se do ní neukládají, takže tu nejsou.
export default function progress({ profileId }, { back }) {
  const el = h('section', 'screen');
  el.style.cssText += `;justify-content:flex-start;align-items:stretch;gap:${u(1.4)};overflow-y:auto`;
  const head = h('div', 'flex items-center'); head.style.gap = u(2);
  const bk = btn(`${icon('back')}Zpět`, 'btn', () => back(), { auto: true });
  bk.style.cssText += `;min-height:${u(5)};min-width:0;font-size:${u(1.8)};padding:0 ${u(2.2)}`;
  const ttl = h('div', 'title', 'Můj <span class="accent">pokrok</span>'); ttl.style.fontSize = u(3.4);
  head.append(bk, ttl);
  el.append(head);

  (async () => {
    const p = await getProfile(profileId);
    if (!p) { back(); return; }
    applyTheme(getTeam(p.team));
    const history = await listHistory(p.id);
    const names = Object.fromEntries(allDrills().map((d) => [d.id, d.name]));
    const now = Date.now();
    const newest = monthStart(now);
    // nejstarší měsíc, do kterého jde listovat: ten s prvním tréninkem (bez historie jen běžící měsíc)
    const oldest = history.length ? monthStart(Math.min(...history.map((e) => e.date))) : newest;
    let start = newest;

    const nav = h('div', 'flex items-center'); nav.style.cssText += `;gap:${u(1.2)};margin-left:auto`;
    const prev = btn('◀', 'btn', () => { if (start > oldest) { start = addMonths(start, -1); paint(); } });
    const next = btn('▶', 'btn', () => { if (start < newest) { start = addMonths(start, 1); paint(); } });
    [prev, next].forEach((b) => { b.style.cssText += `;min-width:${u(6)};min-height:${u(5)};font-size:${u(2)};padding:0`; });
    prev.setAttribute('aria-label', 'Předchozí měsíc'); next.setAttribute('aria-label', 'Další měsíc');
    const mon = h('div', ''); mon.style.cssText = `min-width:${u(20)};text-align:center;font-weight:800;font-size:${u(2.3)};text-transform:capitalize`;
    nav.append(prev, mon, next);
    head.append(nav);

    const tiles = h('div', ''); tiles.style.cssText = `display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:${u(1.2)}`;
    const note = h('div', ''); note.style.cssText = `font-weight:700;font-size:${u(1.8)}`;
    const body = h('div', 'flex'); body.style.cssText += `;gap:${u(2)};align-items:flex-start;flex-wrap:wrap`;
    const cal = h('div', ''); cal.style.cssText = `flex:1.5 1 ${u(44)};min-width:0;display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:${u(0.6)}`;
    const detail = h('div', ''); detail.style.cssText = `flex:1 1 ${u(30)};min-width:0;border:1px solid var(--line);border-radius:var(--r-card);background:linear-gradient(160deg,rgba(255,255,255,.06),rgba(255,255,255,.02));padding:${u(1.6)} ${u(2)};display:flex;flex-direction:column;gap:${u(1)}`;
    body.append(cal, detail);
    const foot = h('div', 'muted', 'Počítají se tréninky. Čas je součet dokončených cviků.'); foot.style.fontSize = u(1.4);
    el.append(tiles, note, body, foot);

    const tile = (big, small) => {
      const t = h('div', ''); t.style.cssText = `border:1px solid var(--line);border-radius:var(--r-btn);background:rgba(255,255,255,.04);padding:${u(0.7)} ${u(1.6)};min-width:0`;
      const b = h('div', ''); b.textContent = big; b.style.cssText = `font-weight:800;font-size:${u(2.6)};letter-spacing:-0.03em;color:var(--c-sun)`;
      const s = h('div', 'muted'); s.textContent = small; s.style.fontSize = u(1.5);
      t.append(b, s); return t;
    };
    const time = (ts) => { const d = new Date(ts); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };

    function showDay(d, cells) {
      cells.forEach(([x, c]) => { c.style.outline = x === d ? `${u(0.3)} solid #fff` : 'none'; });
      detail.replaceChildren();
      const dt = new Date(d.date);
      const hd = h('div', 'eyebrow'); hd.textContent = `${DAY_LABELS[(dt.getDay() + 6) % 7]} ${d.num}. ${dt.getMonth() + 1}. · ${pluralSessions(d.sessions)} · ${fmtDuration(d.seconds)}`;
      detail.append(hd);
      d.entries.forEach((e) => {
        const box = h('div', ''); box.style.cssText = `display:flex;flex-direction:column;gap:${u(0.3)};border-top:1px solid var(--line);padding-top:${u(0.8)}`;
        const l1 = h('div', ''); l1.style.cssText = `font-weight:800;font-size:${u(1.8)}`;
        l1.textContent = `${time(e.date)} · ${fmtDuration(e.seconds)}${e.stars ? ` · ${'★'.repeat(e.stars)}` : ''}`;
        const l2 = h('div', 'muted'); l2.style.cssText = `font-size:${u(1.45)};line-height:1.35`;
        l2.textContent = (e.drills.length ? e.drills.join(', ') : 'Bez zapsaných cviků') + (e.aborted === true ? ' (ukončeno dřív)' : '');
        box.append(l1, l2); detail.append(box);
      });
    }

    function paint() {
      const r = monthReport(history, p.id, start, (id) => names[id] || 'Cvik', now);
      mon.textContent = fmtMonth(start);
      prev.disabled = start <= oldest; next.disabled = start >= newest;
      [prev, next].forEach((b) => { b.style.opacity = b.disabled ? '.35' : '1'; });
      tiles.replaceChildren(tile(String(r.activeDays), r.activeDays === 1 ? 'tréninkový den' : r.activeDays >= 2 && r.activeDays <= 4 ? 'tréninkové dny' : 'tréninkových dnů'),
        tile(String(r.sessions), pluralSessions(r.sessions).replace(/^\d+ /, '')), tile(fmtDuration(r.seconds), 'čas cviků'));
      note.textContent = fmtMonthDelta(r);
      cal.replaceChildren();
      DAY_LABELS.forEach((l) => { const c = h('div', 'eyebrow', l); c.style.cssText = `text-align:center;font-size:${u(1.3)}`; cal.append(c); });
      for (let i = 0; i < r.lead; i++) cal.append(h('div', ''));
      const maxSec = Math.max(1, ...r.days.map((d) => d.seconds));
      const cells = [];
      const base = `height:${u(4.6)};min-width:0;min-height:0;padding:0;border-radius:var(--r-sm);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${u(0.1)};font-size:${u(1.7)};font-weight:700;box-shadow:none`;
      r.days.forEach((d) => {
        let c;
        if (d.sessions) {
          // den s tréninkem je tlačítko (dá se na něj dojet ovladačem); sytost podle odcvičeného času
          c = btn('', 'btn', () => showDay(d, cells));
          const a = 0.3 + 0.7 * (d.seconds / maxSec);
          c.style.cssText += `;${base};background:rgba(var(--acc-rgb),${a.toFixed(2)});color:${a > 0.6 ? 'var(--on-acc)' : '#fff'};border:1px solid ${d.today ? '#fff' : 'transparent'}`;
          c.innerHTML = `<span>${d.num}</span><span style="font-size:${u(1.05)};line-height:1">${d.sessions > 1 ? `${d.sessions}×` : '★'.repeat(d.stars)}</span>`;
          c.setAttribute('aria-label', `${d.num}. ${pluralSessions(d.sessions)}`);
          c.addEventListener('focus', () => showDay(d, cells)); // na TV stačí na den najet
          cells.push([d, c]);
        } else {
          c = h('div', ''); c.textContent = d.num;
          c.style.cssText = `${base};color:var(--c-mute);opacity:${d.future ? 0.3 : 0.75};border:1px ${d.today ? 'solid var(--c-sun)' : 'solid var(--line)'}`;
        }
        cal.append(c);
      });
      // pojistka k události focus: po pohybu ovladačem se ukáže den, na kterém fokus skončil
      cal.onkeyup = () => { const hit = cells.find(([, c]) => c === document.activeElement); if (hit) showDay(hit[0], cells); };
      if (cells.length) showDay(cells[cells.length - 1][0], cells); // výchozí je poslední tréninkový den
      else { detail.replaceChildren(); const e = h('div', 'muted', r.running ? 'Až odcvičíš trénink, uvidíš ho tady.' : 'V tomto měsíci tu nic není.'); e.style.fontSize = u(1.7); detail.append(e); }
    }
    paint();
  })();
  return el;
}
