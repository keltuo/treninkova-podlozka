import { h, btn, u, icon } from '../ui/dom.js';
import { Capacitor } from '@capacitor/core';
import { applyTheme } from '../ui/theme.js';
import { allDrills } from '../domain/trainer.js';
import cardsData from '../content/cards.json';
import links from '../config/links.json';
import { versionLabel } from '../core/version.js';

// Nápověda „Jak to funguje?“ (z výběru hráče): co je potřeba, jak probíhá trénink a jak aplikaci dostat do televize.
// Adresa APK je v src/config/links.json; když je prázdná, tlačítko ke stažení se neukáže.

/** Oddíly nápovědy: [nadpis, odstavce nebo kroky]. Počty se berou z obsahu aplikace, ať text nezastará. */
export function helpSections() {
  return [
    ['Co je potřeba', [
      'Fotbalová tréninková podložka s očíslovanými nebo barevnými poli, míč a obrazovka: televize, tablet, telefon nebo počítač.',
      'Podložku položte před obrazovku tak, aby na ni hráč při cvičení viděl. V sekci Rodiče vyberte tu svoji, aby pole na obrazovce odpovídala těm na zemi.',
    ]],
    ['Jak probíhá trénink', [
      'Vyberte hráče a spusťte Trénink. Aplikace sama sestaví cviky podle úrovně hráče a nastavené délky.',
      'U každého cviku nejdřív proběhne ukázka na obrazovce, pak odpočet 3, 2, 1 a hlas Trenér říká, na které pole má míč nebo noha jít. Číst hráč nemusí.',
      'Mezi cviky je krátká pauza. Trénink jde kdykoli zastavit; v pauze se dá vypnout i hudba.',
      'Na konci hráč dostane hvězdy, zkušenosti a někdy novou kartu fotbalisty.',
    ]],
    ['Co dalšího tu je', [
      `${allDrills().length} cviků ve čtyřech úrovních: s míčem, přeskoky i kroky. Tempo se zrychluje s úrovní hráče.`,
      'Zápas: kola podle hlasu nebo cvik na čas, pro jednoho hráče i pro dva, kteří se střídají.',
      `Sběratelské karty (${cardsData.length} fotbalistů), odměny za pravidelnost, výzva dne a krátká rozcvička.`,
      'Vlastní trénink: vyberte si cviky sami a sestavu si uložte.',
    ]],
    ['Pro rodiče', [
      'Sekce Rodiče je chráněná PINem. Nastavuje se v ní podložka, délka a obtížnost tréninku, tempo, hlas a hudba.',
      'Najdete tam i zálohu a obnovu postupu a týdenní report pro trenéra.',
      'Všechna data zůstávají jen v zařízení. Aplikace nemá účty, reklamy ani nic neodesílá.',
    ]],
  ];
}
/** Postup instalace do televize (Android TV, Google TV). */
export const TV_STEPS = [
  'V televizi nainstalujte z Obchodu Play aplikaci Downloader.',
  'Povolte jí instalaci aplikací: Nastavení → Zabezpečení a omezení → Neznámé zdroje → Downloader.',
  'V Downloaderu zadejte adresu souboru APK uvedenou níže a potvrďte instalaci.',
  'Jde to i přes USB: stáhněte APK do počítače, zkopírujte na flash disk a v televizi ho otevřete správcem souborů.',
];
export const OTHER_DEVICES = [
  ['Android telefon nebo tablet', 'Stáhněte stejný soubor APK, otevřete ho a povolte instalaci z tohoto zdroje.'],
  ['iPad, iPhone, počítač', 'Otevřete tuto stránku v prohlížeči a zvolte Přidat na plochu. Aplikace pak běží i bez internetu.'],
  ['Televize bez Androidu', 'Pokud má prohlížeč, otevřete v něm tuto stránku. Nebo obraz z tabletu či telefonu zrcadlete na televizi.'],
];

const card = () => {
  const c = h('div', '');
  c.style.cssText = `border:1px solid var(--line);border-radius:var(--r-card);background:linear-gradient(160deg,rgba(255,255,255,.06),rgba(255,255,255,.02));padding:${u(1.8)} ${u(2.2)};display:flex;flex-direction:column;gap:${u(1)};min-width:0`;
  return c;
};
const para = (text) => { const p = h('div', 'muted'); p.textContent = text; p.style.cssText = `font-size:${u(1.6)};line-height:1.4`; return p; };

export default function help(_p, { back }) {
  applyTheme(null);
  const el = h('section', 'screen');
  el.style.cssText += `;justify-content:flex-start;align-items:stretch;overflow-y:auto;gap:${u(1.6)}`;
  const head = h('div', 'flex items-center justify-between'); head.style.gap = u(2);
  const ttl = h('div', 'flex flex-col gap-1');
  ttl.append(h('div', 'eyebrow', 'Fotbal · Tréninková podložka'), h('div', 'title', 'Jak to <span class="accent">funguje</span>?'));
  const bk = btn(`${icon('back')}Zpět`, 'btn-primary', () => back(), { auto: true });
  bk.style.minHeight = u(6); bk.style.fontSize = u(2.1);
  const native = Capacitor.isNativePlatform();
  // stažení přes odkaz: prohlížeč soubor uloží a stránka zůstane otevřená
  const download = () => {
    const a = document.createElement('a');
    a.href = links.apk; a.rel = 'noopener'; a.target = '_blank'; a.style.display = 'none';
    document.body.appendChild(a); a.click(); a.remove();
  };
  const acts = h('div', 'flex items-center flex-wrap justify-end'); acts.style.gap = u(1.4);
  if (links.apk && !native) {
    // tlačítko je i nahoře, aby ho rodič našel bez posouvání; postup instalace je níž
    const top = btn('Stáhnout APK do televize', 'btn', download);
    top.style.minHeight = u(6); top.style.fontSize = u(1.9);
    acts.append(top);
  }
  acts.append(bk);
  head.append(ttl, acts);
  const lead = para('Trénink s míčem na podložce pro děti. Trenér hlasem říká, kam s míčem, hráč sbírá hvězdy, odměny a karty fotbalistů.');
  lead.style.fontSize = u(1.9);
  el.append(head, lead);

  const grid = h('div', ''); grid.style.cssText = `display:grid;grid-template-columns:repeat(auto-fit,minmax(${u(38)},1fr));gap:${u(1.4)}`;
  for (const [title, items] of helpSections()) {
    const c = card();
    c.append(h('div', 'eyebrow', title), ...items.map(para));
    grid.append(c);
  }
  el.append(grid);

  // ---- instalace do televize a na další zařízení ----
  const tv = card();
  tv.append(h('div', 'eyebrow', 'Aplikace do televize'));
  if (native) tv.append(para('Tuhle aplikaci už máte nainstalovanou. Stejný soubor APK jde nainstalovat i do televize s Androidem.'));
  const steps = h('ol', ''); steps.style.cssText = `margin:0;padding-left:${u(2.6)};display:flex;flex-direction:column;gap:${u(0.6)};font-size:${u(1.6)};line-height:1.4;color:var(--c-mute);list-style:decimal`;
  TV_STEPS.forEach((s) => { const li = h('li', ''); li.textContent = s; steps.append(li); });
  tv.append(steps);
  if (links.apk) {
    const addr = h('div', ''); addr.textContent = links.apk;
    addr.style.cssText = `font-size:${u(1.45)};font-weight:700;color:var(--c-chalk);word-break:break-all;user-select:all;-webkit-user-select:all;border:1px dashed var(--line);border-radius:var(--r-sm);padding:${u(0.8)} ${u(1.2)}`;
    tv.append(addr);
    if (!native) {
      const dl = btn('Stáhnout APK pro Android a Android TV', 'btn-primary', download);
      dl.style.cssText += `;min-height:${u(6)};font-size:${u(2)};align-self:flex-start`;
      tv.append(dl);
    }
  }
  el.append(tv);

  const other = h('div', ''); other.style.cssText = grid.style.cssText;
  for (const [title, text] of OTHER_DEVICES) { const c = card(); c.append(h('div', 'eyebrow', title), para(text)); other.append(c); }
  const ver = h('div', 'eyebrow'); ver.textContent = versionLabel();
  el.append(other, ver);
  return el;
}
