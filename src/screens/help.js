import { h, btn, icon } from '../ui/dom.js';
import { Capacitor } from '@capacitor/core';
import { applyTheme } from '../ui/theme.js';
import { allDrills } from '../domain/trainer.js';
import { CHALLENGE_XP, TIMER_PREP_SEC } from '../domain/extras.js';
import cardsData from '../content/cards.json';
import links from '../config/links.json';
import { versionLabel } from '../core/version.js';
import './help.css';

// Název v nabídce, kroky, snímek, ikona a nadpis. Snímky jsou z ukázkového profilu.
export function helpSections() {
  return [
    ['První kroky', [
      'Položte podložku před obrazovku a připravte míč. V nabídce Rodiče vyberte stejnou podložku, jakou máte doma.',
      'Zvolte Nový hráč. Zadejte jméno, vyberte hlavní nohu a vytvořte si dres nebo avatar.',
      'Příště stačí vybrat svůj profil. Na televizi se pohybujte šipkami a volbu potvrďte tlačítkem OK.',
    ], 'profiles', 'users', 'Jak začít s tréninkem'],
    ['Trénink', [
      'Na své domovské obrazovce zvolte Trénink. Cviky se sestaví podle úrovně hráče a nastavené délky.',
      'Při prvním tréninku dne můžete začít rozcvičkou nebo zvolit Rovnou trénovat.',
      'Nejdřív si prohlédněte ukázku. Po odpočtu 3, 2, 1 začněte cvičit podle hlasu trenéra.',
    ], 'home', 'play', 'Spusťte první trénink'],
    ['Na podložce', [
      'Sledujte zvýrazněné pole a šipku. Trenér podle cviku hlásí číslo pole, směr nebo stranu.',
      'Ukázku před cvikem jde přeskočit: klepněte dole na Přeskočit ukázku, na ovladači stiskněte OK a v pauze zvolte Přeskočit ukázku. Chcete pomalejší ukázku? Během ukázky stiskněte šipku nahoru nebo klepněte na nápovědu dole. V ukázce z katalogu a z pauzy má televize tři tlačítka: Krok vzad, Start/Stop a Krok vpřed.',
      'Mezi cviky je pauza na oddech. Na konci uvidíte počet hotových cviků, hvězdy a získané body XP.',
    ], 'player', 'ball', 'Kam s míčem a kam s nohou'],
    ['Pauza a hudba', [
      'Během cvičení klepněte na obrazovku nebo stiskněte OK. Čas se zastaví.',
      'Tlačítkem Hudba vypnete nebo zapnete doprovod. Hlas trenéra se nastavuje zvlášť v sekci Rodiče.',
      'Zvolte Pokračovat nebo Ukončit. Při dřívějším konci se do historie zapíšou jen dokončené cviky.',
    ], 'pause', 'pause', 'Jak si dát přestávku'],
    ['Výzva dne', [
      'Otevřete Výzvu dne. Tlačítko Zpět zavře zadání bez připsání bodů.',
      `U úkolu na čas zvolte Spustit časovač. Na přípravu máte ${TIMER_PREP_SEC} sekund. Pak začne samotná výzva.`,
      `Až úkol dokončíte, zvolte Splnil jsem. Získáte ${CHALLENGE_XP} XP. Splnění jde potvrdit jednou denně.`,
    ], 'challenge', 'star', 'Jak splnit dnešní výzvu'],
    ['Můj pokrok', [
      'Doma vyberte kartu Tento týden. Šipkami u názvu měsíce procházejte historii.',
      'Vyberte zvýrazněný den. Uvidíte jednotlivé tréninky, čas dokončených cviků, hvězdy i názvy cviků.',
      'Dva tréninky ve stejný den jsou jeden aktivní den. Zápasy a denní výzvy se do přehledu nepočítají.',
    ], 'progress', 'levels', 'Co jste tento měsíc odcvičili?'],
    ['Vlastní sestava', [
      `Otevřete Cviky a vyberte úroveň. V nabídce je ${allDrills().length} cviků. Dostupnost závisí na podložce.`,
      'Označte cviky, které chcete trénovat. Dalším klepnutím můžete cvik z výběru odebrat.',
      'Zvolte Spustit pro okamžitý trénink nebo Uložit. Uloženou sestavu najdete doma pod tlačítkem Moje.',
    ], 'drills', 'grid', 'Sestavte si vlastní trénink'],
    ['Zápas', [
      'Otevřete Zápas a vyberte Kola, Na čas nebo Kombinaci. Před každou částí uvidíte úkol a bodování; po volbě Jsem připraven běží 5 sekund přípravy.',
      'V Kolech trefujte čísla, která trenér hlásí. S rozhodčím jsou body za rychlost, bez něj se hodnotí jen přesnost. Na čas se 30 sekund počítají opakování cviku.',
      'Zvolte Hraju sám nebo dalšího hráče s vlastním profilem; oba dostanou stejná čísla i cvik. Tlačítko Zpět zápas pozastaví, Odveta zopakuje stejné zadání.',
    ], 'match', 'swords', 'Zahrajte si sami nebo ve dvou'],
    ['Karty a odměny', [
      `Po tréninku můžete získat kartu fotbalisty. V nabídce Karty je album pro ${cardsData.length} hráčů.`,
      'Otevřete získanou kartu. Po otočení si můžete přečíst zajímavost o fotbalistovi.',
      'V Odměnách zjistíte, co už máte a kolik chybí k další odměně. Úroveň tréninku nastavuje rodič.',
    ], 'cards', 'cards', 'Kde najdete své odměny'],
    ['Rodiče a záloha', [
      'Na výběru hráčů zvolte Rodiče. Poprvé zadejte dvakrát stejný čtyřmístný PIN.',
      'V části Trénink nastavte podložku, délku, tempo a zvuk. V části Aktualizace zjistíte, jestli vyšla nová verze.',
      'V části Data a zabezpečení zvolte Zálohovat do souboru. Na novém zařízení použijte Obnovit ze souboru.',
    ], 'parent', 'gear', 'Nastavení a přenos dat'],
    ['Report trenérovi', [
      'V nabídce Rodiče přejděte na Data a zabezpečení a otevřete Týdenní report pro trenéra.',
      'Vyberte hráče a týden. Výchozí je poslední celý týden. Pokud chcete jméno skrýt, zvolte Bez jména.',
      'Na Androidu zvolte Sdílet obrázek a vyberte příjemce. Na webu zvolte Stáhnout obrázek a pošlete ho sami.',
    ], 'report', 'list', 'Jak sdílet týdenní report'],
  ];
}

export const TV_STEPS = [
  'Z Obchodu Play nainstalujte Downloader.',
  'Povolte Downloaderu instalaci z neznámých zdrojů.',
  'Zadejte adresu APK. Po instalaci povolení vypněte.',
  'Alternativně otevřete APK z USB.',
];
export const OTHER_DEVICES = [
  ['Android na mobilu', 'Stáhněte APK a otevřete ho.'],
  ['iOS a počítač', 'V prohlížeči zvolte Přidat na plochu nebo Instalovat aplikaci.'],
  ['Televize bez Androidu', 'Otevřete web v TV nebo zrcadlete obraz z mobilu.'],
];

function installation() {
  const box = h('div', 'guide-install');
  const tv = h('div');
  tv.append(h('h2', '', 'Android TV a Google TV'));
  const steps = h('ol', 'guide-steps');
  TV_STEPS.forEach((s) => steps.append(h('li', '', s)));
  tv.append(steps);

  const other = h('div');
  for (const [title, text] of OTHER_DEVICES) other.append(h('h3', '', title), h('p', '', text));

  box.append(tv, other);
  if (links.apk) box.append(h('div', 'guide-address', links.apk));
  return box;
}

export default function help(_p, { back, onBack }) {
  applyTheme(null);
  const el = h('section', 'screen guide');
  const header = h('div', 'guide-header');
  header.append(h('h1', 'title', 'Jak to <span class="accent">funguje</span>?'));
  if (links.apk && !Capacitor.isNativePlatform()) {
    header.append(btn('Stáhnout APK pro Android a TV', 'btn', () => {
      const a = document.createElement('a');
      a.href = links.apk; a.rel = 'noopener'; a.target = '_blank'; a.click();
    }));
  }
  header.append(btn(`${icon('back')}Zpět`, 'btn', back));
  const layout = h('div', 'guide-layout');
  const nav = h('nav', 'guide-nav', '', { 'aria-label': 'Témata nápovědy' });
  const panel = h('article', 'guide-panel', '', { 'aria-live': 'polite' });
  const sections = helpSections();
  const topics = [...sections.map(([label, , , symbol]) => [label, symbol]), ['Instalace', 'info']];
  let index = 0;

  function zoom(image, trigger) {
    const close = () => {
      overlay.remove();
      header.inert = layout.inert = false;
      onBack(back);
      trigger.focus({ preventScroll: true });
    };
    const overlay = btn('', 'guide-zoom', close);
    overlay.setAttribute('aria-label', 'Zavřít zvětšený obrázek');
    overlay.append(image.cloneNode(), h('span', '', '× Zavřít'));
    header.inert = layout.inert = true;
    el.append(overlay);
    onBack(close);
    overlay.focus();
  }

  function show(i) {
    index = i;
    buttons.forEach((b, n) => b.setAttribute('aria-pressed', String(n === i)));
    panel.replaceChildren();
    version.hidden = i !== sections.length;
    if (i === sections.length) {
      panel.append(installation());
    } else {
      const [, steps, file, , title] = sections[i];
      const picture = btn('', 'guide-picture', () => zoom(image, picture));
      const image = h('img', '', '', { src: `img/art/guide/${file}.webp`, alt: topics[i][0] });
      picture.append(image, h('span', '', 'Zvětšit obrázek'));
      const list = h('ol', 'guide-steps');
      steps.forEach((text) => list.append(h('li', '', text)));
      const content = h('div', 'guide-content');
      content.append(picture, list);
      panel.append(h('h2', '', title), content);
    }
    panel.scrollTop = 0;
    counter.textContent = `${i + 1} / ${topics.length}`;
    prev.disabled = i === 0;
    next.disabled = i === topics.length - 1;
  }

  const buttons = topics.map(([label, symbol], i) =>
    btn(`${icon(symbol)}${label}`, 'guide-topic', () => show(i), { auto: i === 0 }));
  nav.append(...buttons);
  const main = h('div', 'guide-main');
  const footer = h('div', 'guide-footer');
  const counter = h('span', 'muted');
  const version = h('small', 'muted', versionLabel());
  function move(delta) {
    show(index + delta);
    buttons[index].scrollIntoView({ block: 'nearest' });
    if (prev.disabled || next.disabled) buttons[index].focus({ preventScroll: true });
  }
  const prev = btn('‹ Předchozí', 'btn', () => move(-1));
  const next = btn('Další ›', 'btn-primary', () => move(1));
  footer.append(prev, counter, version, next);
  main.append(panel, footer);
  layout.append(nav, main);
  el.append(header, layout);
  show(0);
  return el;
}
