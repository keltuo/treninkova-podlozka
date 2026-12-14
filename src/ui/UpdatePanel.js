// Rodiče → Aktualizace: běžící a dostupná verze, stručné novinky, ruční kontrola, stažení nebo zapnutí nové verze.
// Je až za PINem rodičů; na výběru hráčů se o nové verzi ukáže jen tečka u tlačítka Rodiče.
//   Android telefon/tablet … po potvrzení rodičem otevře oficiální APK v prohlížeči; instalaci potvrdí Android, data zůstávají
//   Android TV            … QR kód na stránku vydání pro telefon a adresa APK pro Downloader
//   web (PWA)             … zapne verzi, která už čeká stažená, a aplikaci načte znovu
//   kopie ze souboru      … odkaz na stránku vydání
import { h, btn, u, icon } from './dom.js';
import { settings } from '../storage/index.js';
import { updateStatus, checkForUpdate, snooze, openExternal, webCheck, webApply } from '../core/update.js';
import { APK_REASONS } from '../domain/update.js';
import { qrSvg } from './qr.js';

const fmtWhen = (ts) => { if (!ts) return ''; const d = new Date(ts); return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

/** panel, row, seg = stavební prvky z obrazovky Rodiče; backupNow(report) = stávající záloha do souboru. */
export function updatePanel({ panel, row, seg, backupNow, s }) {
  const p = panel('Aktualizace');
  const body = h('div', ''); body.style.cssText = `display:flex;flex-direction:column;gap:${u(1.2)}`;
  p.append(body);
  const small = (b) => { b.style.cssText += `;min-height:${u(5)};font-size:${u(1.8)};border-radius:var(--r-sm)`; return b; };
  const text = (t, color) => { const d = h('div', 'muted'); d.textContent = t; d.style.cssText = `font-size:${u(1.5)};line-height:1.35${color ? `;color:${color}` : ''}`; return d; };
  let note = null; // jednorázová zpráva po akci (výsledek kontroly, záloha)
  let confirming = false;

  async function draw(focusLabel) {
    const st = await updateStatus();
    body.replaceChildren();
    const ver = h('div', ''); ver.style.cssText = `font-weight:800;font-size:${u(2)};letter-spacing:-0.02em`;
    ver.textContent = `V zařízení: verze ${st.current || 'neznámá'}`;
    body.append(ver);
    const acts = h('div', 'flex'); acts.style.cssText = `gap:${u(1.2)};flex-wrap:wrap`;

    if (st.available) {
      const nv = h('div', ''); nv.style.cssText = `font-weight:800;font-size:${u(2)};color:var(--c-sun)`;
      nv.textContent = st.kind === 'web' ? `Je připravená nová verze${st.release.version ? ` ${st.release.version}` : ''}` : `Dostupná verze ${st.release.version}`;
      body.append(nv);
      if (st.release.notes && st.release.notes.length) {
        const ul = h('ul', ''); ul.style.cssText = `margin:0;padding-left:${u(2.2)};font-size:${u(1.5)};line-height:1.4;color:var(--c-chalk);list-style:disc`;
        st.release.notes.forEach((n) => { const li = h('li', ''); li.textContent = n; ul.append(li); });
        body.append(ul);
      }
      body.append(text('Hráči, historie, karty a rekordy při aktualizaci zůstávají v zařízení. Pro jistotu si předem můžete udělat zálohu.'));
    }

    if (st.available && st.kind === 'web') {
      const on = small(btn(`${icon('check')}Zapnout novou verzi`, 'btn-primary', async () => {
        const r = await webApply();
        if (r === 'ok') { on.textContent = 'Zapínám…'; return; } // stránka se za okamžik načte znovu
        if (r === 'busy') return;                                 // opakovaný stisk
        note = [r === 'windows' ? 'Aplikace je otevřená i v jiném okně nebo záložce. Zavřete je (může tam běžet trénink) a zkuste to znovu.' : 'Nová verze teď není připravená. Zkuste Zkontrolovat aktualizace.', true];
        draw('Zapnout novou verzi');
      }));
      acts.append(on);
      body.append(text('Nová verze už je stažená. Po zapnutí se aplikace načte znovu.'));
    } else if (st.available && st.kind === 'android' && st.offer && st.offer.ok) {
      if (confirming) {
        // potvrzení rodičem: nejdřív nabídka zálohy, potom teprve stažení
        const box = h('div', ''); box.style.cssText = `display:flex;flex-direction:column;gap:${u(1)};padding:${u(1.4)};border:1px solid var(--c-sun);border-radius:var(--r-btn);background:rgba(var(--acc-rgb),.1)`;
        box.append(text(`Stáhnout verzi ${st.release.version}? Otevře se prohlížeč a stáhne instalační soubor z oficiálního vydání. Instalaci potom potvrdíte v Androidu; aplikaci neodinstalovávejte.`, 'var(--c-chalk)'));
        const r2 = h('div', 'flex'); r2.style.cssText = `gap:${u(1.2)};flex-wrap:wrap`;
        r2.append(
          small(btn('Nejdřív zálohovat', 'btn', async () => { await backupNow((t, bad) => { note = [t, bad]; }); draw('Stáhnout a nainstalovat'); })),
          small(btn(`${icon('check')}Stáhnout a nainstalovat`, 'btn-primary', () => { confirming = false; openExternal(st.release.apkUrl); note = ['Stažení jsme předali prohlížeči. Po stažení soubor otevřete a instalaci potvrďte. Pokud se nic nespustilo, zkuste to znovu nebo si v prohlížeči otevřete stránku vydání na GitHubu.', false]; draw(); })),
          small(btn('Zrušit', 'btn', () => { confirming = false; draw('Stáhnout aktualizaci'); })),
        );
        box.append(r2); body.append(box);
      } else acts.append(small(btn(`${icon('check')}Stáhnout aktualizaci`, 'btn-primary', () => { confirming = true; draw('Stáhnout a nainstalovat'); })));
    } else if (st.available && st.kind === 'tv' && st.offer && st.offer.ok) {
      // televize: QR kód pro telefon a adresa APK pro Downloader (návod je v „Jak to funguje?“)
      const qrRow = h('div', 'flex'); qrRow.style.cssText = `gap:${u(2)};align-items:center;flex-wrap:wrap`;
      const qr = h('div', ''); qr.style.cssText = `width:${u(18)};height:${u(18)};flex:none;border-radius:var(--r-sm);overflow:hidden;background:#fff`;
      try { qr.innerHTML = qrSvg(st.release.pageUrl); } catch (e) { qr.textContent = ''; } // stránka právě této ověřené verze, ne „latest“
      const col = h('div', ''); col.style.cssText = `display:flex;flex-direction:column;gap:${u(0.8)};min-width:0;flex:1`;
      col.append(text('Načtěte kód telefonem: otevře oficiální stránku s novou verzí.', 'var(--c-chalk)'),
        text('Do televize se nová verze instaluje stejně jako poprvé, přes ni stávající aplikaci (návod: Jak to funguje? na výběru hráčů). Adresa pro Downloader:'));
      const addr = h('div', ''); addr.textContent = st.release.apkUrl || st.release.pageUrl; addr.style.cssText = `font-size:${u(1.4)};font-weight:700;word-break:break-all;color:var(--c-sun)`;
      col.append(addr);
      qrRow.append(qr, col); body.append(qrRow);
    } else if (st.available && (st.kind === 'android' || st.kind === 'tv')) {
      // novou verzi nejde bezpečně nainstalovat přes tu stávající: žádný odkaz ani návod, jen důvod
      body.append(text(APK_REASONS[(st.offer && st.offer.reason) || 'no-apk'], '#FFB86B'));
    } else if (st.available && st.kind === 'file') {
      acts.append(small(btn('Otevřít stránku vydání', 'btn-primary', () => openExternal(st.release.pageUrl))));
      body.append(text('Tahle kopie běží ze souboru v zařízení. Novou si stáhnete ze stránky vydání.'));
    } else if (!st.available) {
      body.append(text(st.kind === 'web' ? 'Webová verze se aktualizuje sama: novou stáhne na pozadí a zapne po zavření všech oken, nebo tady na vaše přání.'
        : st.checkedAt ? `Máte aktuální verzi. Naposledy zkontrolováno ${fmtWhen(st.checkedAt)}.` : 'Zatím nezkontrolováno.'));
    }

    if (st.available && st.kind !== 'web' && !confirming) {
      acts.append(small(btn(st.snoozed ? 'Připomenutí odloženo' : 'Připomenout později', 'btn', async () => { await snooze(st.release.version); note = ['Dobře, tečka u Rodičů se na tři dny schová.', false]; draw('Připomenutí odloženo'); })));
    }
    const check = small(btn('Zkontrolovat aktualizace', 'btn', async () => {
      if (check.dataset.busy) return; check.dataset.busy = '1'; // opakovaný stisk
      check.textContent = 'Kontroluji…';
      if (st.kind === 'web') { const ok = await webCheck(); note = ok ? null : ['Kontrola se nepovedla. Zkuste to, až budete připojeni.', true]; }
      else { const r = await checkForUpdate(); note = r.ok ? null : ['Kontrola se nepovedla (bez připojení nebo chyba serveru). Aplikace funguje dál, zkuste to později.', true]; }
      confirming = false; draw('Zkontrolovat aktualizace');
    }));
    if (!confirming) acts.append(check);
    if (acts.children.length) body.append(acts);
    if (note) { body.append(text(note[0], note[1] ? '#FF6B6B' : 'var(--c-sun)')); note = null; }
    else if (st.error && st.kind !== 'web') body.append(text('Poslední kontrola se nepovedla. Aplikace funguje dál.', '#FFB86B'));

    if (st.kind !== 'web') {
      body.append(row('Automatická kontrola', seg([[true, 'Jednou denně'], [false, 'Vypnuto']], s.updateCheck !== false, async (v) => { s.updateCheck = v; await settings.save({ updateCheck: v }); })));
      body.append(text('Aplikace se zeptá GitHubu na poslední vydání. Neposílá žádné údaje o hráčích ani o zařízení a trénink tím neruší.'));
    }
    if (focusLabel) { const b = [...body.querySelectorAll('button')].find((x) => x.textContent.includes(focusLabel)); if (b) b.focus(); }
  }
  draw();
  return p;
}
