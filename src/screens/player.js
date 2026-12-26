import { createMatView } from '../ui/MatView.js';
import { h, btn, u, icon, jerseyEl } from '../ui/dom.js';
import { getVoiceMode, say, sayGroup, stopVoice, voiceBusy, sfx, playMusic, stopMusic, pauseMusic, resumeMusic, getVolume, setVolume } from '../core/audio.js';
import { settings, musicTogglePatch } from '../storage/index.js';
import { REST_SEC, beatMs, TYPE_NAMES, drillType, weakFootOf, tempoLabel } from '../domain/trainer.js';
import { patternFor, directionKey, zonePoint } from '../config/mats.js';
import { createFootworkView } from '../ui/FootworkView.js';
import { instructionKey, advancePreview } from '../domain/instructions.js';
import { footworkFor, stepAt, nextStepTime, demoPlan, stepNeighbor, stepStart } from '../domain/footwork.js';
import { isTv } from '../core/device.js';

// Přehrávač tréninku: ukázka → 3-2-1-hraj → zóny v tempu → pauza → další cvik. OK = pauza, Back = nabídka ukončení.
// V pauze jde tlačítkem „Ukaž mi cvik“ pustit ukázku právě běžícího cviku; trénink mezitím stojí a po návratu pokračuje, kde přestal.
// Cviky s polem "footwork" mají v ukázce práci nohou (obě chodidla, dotyk, dráha) a jde ji zpomalit, pustit znovu, zastavit a krokovat.
// S parametrem demo ({ close }) je to jen ukázka jednoho cviku z katalogu („Vyzkoušet cvik“): opakuje se bez časového limitu,
// bez hudby, odpočtu a výsledku; nic se nikam nezapisuje. OK, Zpět i tlačítko Zavřít volají demo.close().
// HUD: nahoře dres hráče + název cviku + segmentový postup tréninku + časovač; uprostřed podložka; dole fáze a nápověda.
const PREVIEW_SEC = 6;
// Volba hráče přežije zavření katalogu, ale nemění rodičovské nastavení ani uložený profil.
const mutedProfiles = new Set();

export default function player({ profile, workout, mat: matCfg, tempoMul = 1, demo = null }, { go, onBack }) {
  const el = h('section', 'screen');
  // rozložení: záhlaví nahoře, podložka co největší uprostřed, lišta dole (i na televizi; boční sloupce se neosvědčily, textům chyběla šířka)
  const wide = false;
  el.style.cssText += wide
    ? `;flex-direction:row;align-items:stretch;justify-content:space-between;overflow:hidden;padding:${u(2)} ${u(3)};gap:${u(2)}`
    : `;justify-content:space-between;overflow:hidden;padding:${u(1.2)} ${u(3)} ${u(1.1)};gap:${u(0.7)}`;

  // ---- horní lišta ----
  const head = h('div', 'w-full flex items-center justify-between');
  head.style.gap = u(3);
  const left = h('div', 'flex items-center');
  left.style.gap = u(1.8);
  left.append(jerseyEl(profile, wide ? 5 : 4.4));
  if (wide) left.style.cssText += ';flex-direction:column;align-items:flex-start;min-width:0;max-width:100%';
  const ttlBox = h('div', 'flex flex-col');
  ttlBox.style.gap = u(0.3);
  ttlBox.style.cssText += ';min-width:0;max-width:100%';
  const counter = h('div', 'eyebrow');
  const title = h('div', '');
  title.style.cssText = `font-weight:800;font-size:${u(2.4)};letter-spacing:-0.03em;line-height:1.05`;
  const chips = h('div', 'flex');
  chips.style.cssText = `gap:${u(0.8)};margin-top:${u(0.5)};flex-wrap:wrap`;
  const task = h('div', ''); // co má hráč dělat (text k hlasu Trenéra)
  task.style.cssText = `font-size:${u(1.8)};font-weight:600;color:var(--c-chalk);opacity:.85;flex:1;min-width:0;max-width:${u(46)};padding:0 ${u(2)};text-align:center;line-height:1.3`;
  ttlBox.append(counter, title, chips);
  left.append(ttlBox);

  // segmenty postupu tréninku (jeden na cvik)
  const segs = h('div', 'flex flex-1');
  segs.style.cssText = wide ? `gap:${u(0.6)};width:${u(15)};max-width:100%` : `gap:${u(0.7)};max-width:${u(28)};min-width:${u(10)}`;
  const segFill = workout.map(() => {
    const s = h('div', '');
    s.style.cssText = `flex:1;height:${u(0.9)};border-radius:99px;background:rgba(255,255,255,.12);overflow:hidden`;
    const f = h('div', '');
    f.style.cssText = 'width:0%;height:100%;border-radius:99px;background:linear-gradient(90deg,var(--c-sun),var(--acc-soft))';
    s.append(f); segs.append(s);
    return f;
  });

  // časovač (tenký kruh + číslo)
  const ring = h('div', 'relative');
  ring.style.cssText = `width:${u(8)};height:${u(8)};flex:none`;
  ring.innerHTML = `<svg viewBox="0 0 100 100" class="w-full h-full" style="transform:rotate(-90deg)"><defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--acc-soft)"/><stop offset="1" style="stop-color:var(--c-sun)"/></linearGradient></defs>
    <circle cx="50" cy="50" r="44" fill="none" stroke="#ffffff14" stroke-width="6"/>
    <circle id="arc" cx="50" cy="50" r="44" fill="none" stroke="url(#rg)" stroke-width="6" stroke-linecap="round" style="filter:drop-shadow(0 0 3px rgba(var(--acc-rgb),.6))" stroke-dasharray="276.46" stroke-dashoffset="0"/></svg>
    <div id="big" class="absolute inset-0 flex items-center justify-center font-extrabold" style="font-size:${u(3.1)};letter-spacing:-0.05em"></div>`;
  const arc = ring.querySelector('#arc');
  const big = ring.querySelector('#big');
  head.append(left, task, segs, ring);

  // ---- podložka přes celou střední část + velký odpočet nad ní ----
  const mid = h('div', wide ? 'flex items-center justify-center' : 'w-full flex-1 flex items-center justify-center');
  const mat = createMatView({ mat: matCfg, room: true });
  mid.style.cssText += wide ? `;min-height:0;position:relative;flex:none;height:100%;aspect-ratio:${mat.aspect};max-width:calc(100% - ${u(34)})` :  ';min-height:0;position:relative';
  mat.el.style.cssText = 'width:100%;height:100%';
  mid.appendChild(mat.el);
  const fwView = createFootworkView(mat.el, matCfg); // práce nohou v ukázce (kreslí se do stejného SVG jako podložka)
  const cd = h('div', '');
  cd.style.cssText = `position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;` +
    `font-weight:800;font-size:${u(30)};letter-spacing:-0.06em;color:#fff;text-shadow:0 0 ${u(6)} rgba(var(--acc-rgb),.7),0 ${u(.8)} ${u(4)} rgba(0,0,0,.8);opacity:0`;
  mid.appendChild(cd);

  // ---- spodní lišta ----
  const foot = h('div', 'w-full flex items-center justify-between');
  const pill = h('div', 'flex items-center');
  pill.style.cssText = `gap:${u(1.2)};padding:${u(0.7)} ${u(2.2)};border-radius:var(--r-btn);font-weight:800;font-size:${u(1.7)};letter-spacing:-0.01em;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.06)`;
  const dot = h('span', '');
  dot.style.cssText = `width:${u(1.3)};height:${u(1.3)};border-radius:50%;background:var(--c-sun);flex:none`;
  const pillText = h('span', '');
  pill.append(dot, pillText);
  const hint = h('div', 'eyebrow'); hint.textContent = 'OK = pauza · Zpět = konec';
  // ovládání ukázky práce nohou: dotykem tlačítka, na ovladači šipky (tlačítka nejsou ve fokusu, OK zůstává pauza tréninku)
  const ctl = h('div', 'flex items-center');
  ctl.style.cssText = `gap:${u(0.8)};display:none`;
  const ctlBtn = (label, fn, box = ctl, refocus = true) => {
    const b = h('button', '', label); b.type = 'button'; b.tabIndex = -1;
    b.style.cssText = `min-height:34px;min-width:44px;padding:${u(0.6)} ${u(1.4)};border-radius:var(--r-btn);font-weight:700;font-size:${u(1.45)};white-space:nowrap;color:var(--c-chalk);border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.08);cursor:pointer`;
    b.addEventListener('click', (e) => { e.stopPropagation(); fn(); if (refocus) el.focus({ preventScroll: true }); });
    box.append(b); return b;
  };
  ctlBtn('↑ Pomalu', () => demoSlow());
  ctlBtn('← Znovu', () => demoReplay());
  const bHold = ctlBtn('↓ Stop', () => demoHold());
  const bStep = ctlBtn('→ Krok', () => demoStep());
  // ukázka puštěná z pauzy: návrat do pauzy a pokračování v tréninku (na ovladači OK nebo Zpět = pauza)
  const pk = h('div', 'flex items-center');
  pk.style.cssText = `gap:${u(0.8)};display:none`;
  if (demo) { ctlBtn('✕ Zavřít', () => closeDemo(), pk, false); pk.style.display = 'flex'; }
  else {
    ctlBtn('Zpět do pauzy', () => setPaused(true, true), pk, false);
    ctlBtn('▶ Pokračovat', () => setPaused(false), pk);
  }
  // ukázku před cvikem jde v tréninku přeskočit rovnou na odpočet (dotykem tady, na ovladači přes pauzu)
  const bSkip = ctlBtn('Přeskočit ukázku ▶', () => skipPreview(), foot);
  bSkip.style.display = 'none';
  const voiceButton = ctlBtn('', toggleInstructions, foot);
  voiceButton.setAttribute('aria-label', 'Hlas v ukázce');
  voiceButton.setAttribute('aria-keyshortcuts', '0');
  // Televize: v ukázce cviku (z katalogu, ze zápasu i z pauzy) jsou jen tři tlačítka v řadě. Šipky doleva a doprava mezi nimi
  // přesouvají výběr, OK vybrané tlačítko jednou stiskne a výběr na něm zůstane, Zpět ukázku opustí.
  const tv = isTv();
  const tvRow = h('div', 'flex items-center');
  tvRow.style.cssText = `gap:${u(1.2)};display:none`;
  const tvBtn = (label, fn) => {
    const b = h('button', '', label); b.type = 'button'; b.tabIndex = 0;
    const paint = (on) => { b.style.cssText = `min-height:${u(5.4)};min-width:${u(15)};padding:${u(0.6)} ${u(2)};border-radius:var(--r-btn);font-weight:800;font-size:${u(1.9)};white-space:nowrap;cursor:pointer;color:${on ? 'var(--on-acc)' : 'var(--c-chalk)'};border:2px solid ${on ? 'var(--c-sun)' : 'rgba(255,255,255,.22)'};background:${on ? 'linear-gradient(180deg,var(--acc-soft),var(--c-sun))' : 'rgba(255,255,255,.08)'};box-shadow:${on ? `0 0 ${u(1.6)} rgba(var(--acc-rgb),.55)` : 'none'};transform:${on ? 'scale(1.06)' : 'none'};outline:none`; };
    paint(false); b.paintSel = paint;
    b.addEventListener('focus', () => tvFocus(b)); // i fokus odjinud (dotyk, čtečka) přesune zvýraznění
    b.addEventListener('click', (e) => { e.stopPropagation(); fn(); tvFocus(b); });
    tvRow.append(b); return b;
  };
  const tvBack = tvBtn('Krok vzad', () => tvStep(-1));
  const tvPlay = tvBtn('Stop', () => tvToggle());
  const tvFwd = tvBtn('Krok vpřed', () => tvStep(1));
  const tvBtns = [tvBack, tvPlay, tvFwd];
  foot.append(pill, ctl, tvRow, voiceButton, bSkip, pk, hint);
  foot.style.flexWrap = 'wrap';
  foot.style.gap = u(0.5);

  if (wide) {
    const col = (align) => { const c = h('div', 'flex flex-col'); c.style.cssText = `flex:1 1 0;min-width:0;justify-content:space-between;align-items:${align}`; return c; };
    const lc = col('flex-start'); lc.append(left, pill);
    const rc = col('flex-end'); const rt = h('div', 'flex flex-col'); rt.style.cssText = `align-items:flex-end;gap:${u(1.4)}`; rt.append(ring, segs); rc.append(rt, hint);
    el.append(lc, mid, rc);
  } else el.append(head, mid, foot);

  // ---- stav ----
  let idx = 0;
  let phase = 'preview'; // preview | countdown | play | rest
  let t = 0;             // ms ve fázi
  let paused = false;
  let beat = -1;
  let cdLast = 4;
  let curPass = 0;
  let done = 0;
  let last = performance.now();
  let overlay = null;
  let said = { almost: false, praise: 0, next: false };
  let slow = false; // ukázka znovu pomalu (šipka nahoru / klepnutí na nápovědu)
  let fw = null;       // práce nohou pro právě ukazovaný cvik (null = dosavadní ukázka)
  let fwSerial = -1;   // naposledy vykreslený krok
  let fwZone = null;   // zóna, kde byl míč v předchozím kroku (pro rozsvícení šipky)
  let hold = false;    // ukázka stojí (pauza ukázky nebo krokování); čas ukázky neběží
  let peek = null;     // ukázka puštěná z pauzy: uložený stav tréninku, do kterého se vrátí (null = běžný chod)
  let pillState = { text: '', strong: false };

  const drill = () => workout[idx];
  const isTap = (d) => drillType(d) === 'ball' && patternFor(d, matCfg).every((z) => z === 1);
  const pat = (d) => patternFor(d, matCfg);
  // Jeden "úder" cviku; vrací klíč hlášky. Typ "jump" = míč stojí, hráč ho přeskakuje (vlevo/vpravo).
  const hi = (d, z, b, glideMs) => {
    const pt = pat(d);
    const next = pt.length > 1 ? pt[(b + 1) % pt.length] : null; // kam to půjde příště
    if (isTap(d)) { // míč stojí a hráč na něj jen klepe podrážkou: místo míče se ukazují chodidla
      const both = !d.foot || d.foot === 'both';
      mat.tap(both ? (b % 2 === 0 ? 'left' : 'right') : d.foot);
      return null; // během klepání se nehlásí "jedna, jedna…"
    }
    if (d.type === "jump") {
      const sides = d.sides || ["left", "right"];
      const side = sides[b % sides.length];
      mat.jump(side, glideMs);
      mat.hintSide(sides[(b + 1) % sides.length]); // šipka k další straně svítí a pulzuje
      return `side_${side}`;
    }
    if (d.type === "step" && d.feet !== "pair") {
      // Twister: levá a pravá noha střídavě, každá zvlášť
      // levá noha jen na levá čísla, pravá jen na pravá (nohy se nekříží); střed bere nohu, která tam byla předtím
      const side = (zz) => { const dx = zonePoint(matCfg, zz).x - matCfg.ball.x; return dx < -12 ? 'left' : dx > 12 ? 'right' : null; };
      const foot = (d.footSeq && d.footSeq[b % d.footSeq.length]) || side(z) || side(pt[(b - 1 + pt.length) % pt.length]) || (b % 2 === 0 ? 'left' : 'right');
      mat.step(z, foot, glideMs, next);
      return `zone_${z}`;
    }
    if (d.type === "step") mat.jump(z, glideMs); else mat.highlight(z, d.foot === "both" ? undefined : d.foot, glideMs);
    if (drillType(d) === 'ball') { // pracovní noha u míče: zadaná; u cviků na obě nohy jedna celou dobu, a až když míč přejde na druhou stranu podložky, přehodí se
      mat.ballFeet(z, workFoot(d, z), glideMs, !!d.travel);
    }
    mat.hint(z, next);
    // u jednoduchých cviků se místo čísla hlásí směr (doleva, dopředu, šikmo…)
    if (d.call === 'direction' && pt.length > 1) { const k = directionKey(matCfg, pt[(b - 1 + pt.length) % pt.length], z); if (k) return k; }
    return `zone_${z}`;
  };
  // Pracovní noha u cviků "na obě nohy": převalování míče jednou nohou, druhá stojí; noha se mění jen při přechodu vlevo/vpravo
  let wf = null;
  const sideOf = (z) => { const dx = zonePoint(matCfg, z).x - matCfg.ball.x; return dx < -12 ? 'left' : dx > 12 ? 'right' : null; };
  const workFoot = (d, z) => {
    if (d.foot === 'left' || d.foot === 'right') return d.foot;
    const sd = sideOf(z);
    if (sd) wf = sd; else if (!wf) { const sides = new Set(pat(d).map(sideOf).filter(Boolean)); wf = sides.size === 1 ? [...sides][0] : (profile.hand === 'left' ? 'left' : 'right'); }
    return wf;
  };
  const glide = (ms) => Math.max(120, Math.min(450, ms * 0.6));
  const setArc = (frac) => arc.setAttribute('stroke-dashoffset', String(276.46 * (1 - Math.max(0, Math.min(1, frac)))));
  const setSeg = (frac) => segFill.forEach((f, i) => { f.style.width = `${(i < idx ? 1 : i === idx ? frac : 0) * 100}%`; });
  const setPill = (text, strong) => {
    pillState = { text, strong };
    pillText.textContent = text;
    pill.style.background = strong ? 'linear-gradient(180deg,var(--acc-soft),var(--c-sun))' : 'rgba(255,255,255,.06)';
    pill.style.color = strong ? 'var(--on-acc)' : 'var(--c-chalk)';
    dot.style.background = strong ? 'var(--on-acc)' : 'var(--c-sun)';
  };
  const flash = (text) => { // velké číslo / slovo přes podložku
    cd.textContent = text;
    if (cd.animate) cd.animate([{ opacity: 0, transform: 'scale(.55)' }, { opacity: 1, transform: 'scale(1.04)', offset: 0.28 }, { opacity: 0, transform: 'scale(1.12)' }], { duration: 950, easing: 'ease-out', fill: 'forwards' });
    else cd.style.opacity = 1;
  };
  const chipEl = (text) => {
    const c = h('div', '', text);
    c.style.cssText = `padding:${u(0.3)} ${u(1.2)};border-radius:var(--r-sm);font-size:${u(1.3)};font-weight:600;letter-spacing:.04em;text-transform:uppercase;border:1px solid rgba(255,255,255,.18);color:var(--c-mute)`;
    return c;
  };

  // Časování ukázky: jeden průchod = celé číslo vzorů, nejméně PREVIEW_SEC; ukázka běží dvakrát, "pomalu" je jediný průchod
  const previewPlan = (d) => demoPlan({
    beat: beatMs(d, tempoMul) * (slow ? 2.4 : 1.2),
    beats: fw ? fw.beats : (drillType(d) === 'jump' ? (d.sides || ['left', 'right']).length : Math.max(2, pat(d).length)),
    slow, wholeCycle: !!fw, minMs: PREVIEW_SEC * 1000,
  });
  // Ztišení platí jen pro pokyny této ukázky, ne pro povely v tréninku.
  let muted = mutedProfiles.has(profile.id);
  let afterSpeech = 0;
  let speaking = false;
  const canSpeak = () => getVoiceMode() === 'voice' && getVolume('voice') > 0;
  const guided = () => !!(demo || peek || slow || hold);
  function paintVoice() {
    voiceButton.style.display = phase === 'preview' && guided() && canSpeak() && !tvDemo() ? '' : 'none';
    const shortcut = window.innerWidth >= 1000 ? '0 · ' : '';
    voiceButton.textContent = shortcut + (muted ? 'Hlas vypnutý' : 'Hlas zapnutý');
    voiceButton.setAttribute('aria-pressed', String(!muted));
  }
  function silence() {
    afterSpeech = 0;
    if (speaking && voiceBusy()) stopVoice();
    speaking = false;
  }
  function narrate() {
    if (phase !== 'preview' || !guided() || muted || !canSpeak() || document.hidden) return;
    const key = instructionKey(drill(), fw, fwSerial);
    if (!key) return;
    afterSpeech = 0;
    stopVoice();
    say(key, { kind: 'phrase' });
    speaking = true;
  }
  function toggleInstructions() {
    muted = !muted;
    if (muted) mutedProfiles.add(profile.id); else mutedProfiles.delete(profile.id);
    if (muted) silence(); else narrate();
    paintVoice();
  }
  const paintDemo = () => { // popisek fáze a tlačítka ukázky
    const base = hold ? 'Ukázka stojí' : slow ? 'Ukázka pomalu' : 'Ukázka';
    setPill(fw && fwSerial >= 0 ? `${base} · krok ${(fwSerial % fw.steps.length) + 1}/${fw.steps.length}` : base, false);
    paintVoice();
    bHold.textContent = hold ? '↓ Hrát' : '↓ Stop';
    tvPlay.textContent = hold ? 'Start' : 'Stop';
  };
  // ---- televize: ukázka se třemi tlačítky ----
  const tvDemo = () => tv && !!(demo || peek) && phase === 'preview' && !paused;
  function tvToggle() { if (!tvDemo()) return; hold = !hold; if (hold) silence(); else if (!fw) narrate(); paintDemo(); }
  // Zastaví ukázku a posune ji přesně o jeden krok vpřed nebo vzad, dokola (první ↔ poslední). Kroky práce nohou mají různé
  // délky, proto se skáče na začátek kroku; cviky bez práce nohou se krokují po polích podložky v pořadí cviku.
  function tvStep(dir) {
    if (!tvDemo()) return;
    const d = drill();
    const { bm, passMs, passes } = previewPlan(d);
    const pass = Math.min(passes - 1, Math.floor(t / passMs));
    hold = true; afterSpeech = 0;
    if (fw) {
      const n = fw.steps.length;
      const target = stepNeighbor(fwSerial < 0 ? -1 : fwSerial % n, n, dir);
      t = pass * passMs + stepStart(fw, target, bm) + 0.01;
      fwSerial = -1; // i stejný krok (cvik s jediným krokem) se znovu ukáže a přečte
    } else {
      // přeskoky střídají strany, ostatní cviky pole podložky v pořadí cviku
      const n = drillType(d) === 'jump' ? (d.sides || ['left', 'right']).length : Math.max(1, pat(d).length);
      const target = stepNeighbor(beat < 0 ? -1 : beat % n, n, dir);
      t = pass * passMs + target * bm + 0.01;
      beat = -1;
    }
    step(0);
    paintDemo();
  }
  // Zvýraznění vybraného tlačítka se řídí vlastním výběrem, ne událostmi fokusu: ty v okně na pozadí nepřicházejí.
  let tvSel = null;
  function tvFocus(b = tvPlay) {
    if (tvSel !== b) { tvSel = b; tvBtns.forEach((x) => x.paintSel(x === b)); }
    if (document.activeElement !== b) b.focus({ preventScroll: true });
  }
  function paintTv() { // které ovládání je vidět
    const on = tv && !!(demo || peek);
    tvRow.style.display = on ? 'flex' : 'none';
    if (on) { ctl.style.display = 'none'; pk.style.display = 'none'; hint.style.display = ''; hint.textContent = demo ? '← → vybrat · OK potvrdit · Zpět = zavřít' : '← → vybrat · OK potvrdit · Zpět = pauza'; }
  }
  const fwActive = () => !!fw && phase === 'preview' && !paused;
  function demoSlow() { if (phase === 'preview' && !paused) enter('preview', true); }
  function demoReplay() { if (fwActive() || (demo && phase === 'preview')) enter('preview', true, false); }
  function demoHold() { if (fwActive()) { hold = !hold; paintDemo(); } }
  function demoStep() { // zastaví ukázku a posune ji o jeden krok; za posledním krokem průchodu začne průchod znovu
    if (!fwActive()) return;
    const { bm, passMs, passes } = previewPlan(drill());
    const pass = Math.min(passes - 1, Math.floor(t / passMs));
    hold = true;
    t = pass * passMs + nextStepTime(fw, t - pass * passMs, bm, passMs, 0);
    step(0);
  }

  // Přeskočit jde jen ukázku před cvikem v tréninku; ukázka z katalogu a z pauzy se zavírá svým tlačítkem.
  const canSkip = () => phase === 'preview' && !demo && !peek;
  function skipPreview() { if (canSkip() && !paused) { stopVoice(); enter('countdown'); } }

  function enter(p, again = false, slowAgain = again, loop = false) {
    silence();
    phase = p; slow = p === 'preview' && again && slowAgain;
    t = 0; beat = -1; cdLast = 4; curPass = 0; wf = null; mat.reset();
    fwView.hide(); hold = false; fwSerial = -1; fwZone = null;
    const d = drill();
    fw = p === 'preview' ? footworkFor(d, matCfg, pat(d), profile.hand) : null;
    paintVoice();
    bSkip.style.display = canSkip() ? '' : 'none';
    ctl.style.display = fw || demo ? 'flex' : 'none'; // ukázka z katalogu má Pomalu a Znovu i u cviků bez práce nohou
    bHold.style.display = bStep.style.display = fw ? '' : 'none';
    hint.textContent = demo ? (fw ? 'OK = zavřít' : 'OK = zavřít · ↑ = pomalu') : peek ? (fw ? 'OK = zpět do pauzy' : 'OK = zpět do pauzy · ↑ = pomalu') : p === 'preview' && !fw ? 'OK = pauza · ↑ = ukázat pomalu · Zpět = konec' : 'OK = pauza · Zpět = konec';
    if (p === 'preview') {
      if (!peek) said = { almost: false, praise: 0, next: false }; // ukázka z pauzy nesmí vynulovat hlášky rozehraného cviku
      counter.textContent = demo ? 'Ukázka cviku' : `Cvik ${idx + 1} z ${workout.length}`;
      title.textContent = d.name;
      chips.replaceChildren(chipEl(TYPE_NAMES[drillType(d)]));
      if (drillType(d) === 'ball') {
        chips.append(chipEl(d.foot === 'left' ? 'Levá noha' : d.foot === 'right' ? 'Pravá noha' : 'Obě nohy'));
        if (d.foot === weakFootOf(profile.hand)) { const w = chipEl('Slabší noha'); w.style.color = 'var(--c-sun)'; w.style.borderColor = 'var(--c-sun)'; chips.append(w); }
      }
      chips.append(chipEl(tempoLabel(tempoMul)));
      task.textContent = d.info || '';
      // Trenér řekne název cviku a co má hráč dělat; slabší noha se připomene jen nakrátko
      if (!again) { say(`drill_${d.id}`, { kind: 'phrase' }); say(`task_${d.id}`, { kind: 'phrase' }); if (d.foot === weakFootOf(profile.hand)) sayGroup('weak'); }
      if (guided() && !loop) { stopVoice(); if (!fw) narrate(); }
      paintDemo(); paintTv(); big.textContent = ''; setArc(1); if (!peek) setSeg(0);
    } else if (p === 'countdown') { setPill('Připrav se', false); task.textContent = ''; }
    else if (p === 'play') { setPill('Hraj!', true); }
    else if (p === 'rest') {
      done++; sfx('success'); if (workout[idx + 1]) sayGroup('rest'); setSeg(1);
      const nx = workout[idx + 1];
      setPill(nx ? `Odpočinek · další: ${nx.name}` : 'Hotovo!', false);
    }
  }

  function step(dt) {
    if (phase !== 'preview') t += dt;
    const d = drill();
    if (phase === 'preview') {
      // ukázka proběhne dvakrát (po sobě, od začátku)
      const { bm, passMs, passes, pvMs } = previewPlan(d);
      if (speaking && !voiceBusy()) {
        speaking = false;
        // Při pomalé ukázce nech po větě čas na zopakování pohybu.
        if (slow && fw && !hold) afterSpeech = 800;
      }
      if (!hold) {
        const gap = Math.min(dt, afterSpeech);
        afterSpeech -= gap;
        t = advancePreview(t, dt - gap, fw, bm, passMs, speaking);
      }
      const pass = Math.min(passes - 1, Math.floor(t / passMs));
      if (pass !== curPass) { curPass = pass; beat = -1; wf = null; mat.reset(); fwView.hide(); fwSerial = -1; fwZone = null; }
      if (fw) { // práce nohou: kroky místo úderů, oba průchody stejně dlouhé jako dosud
        const position = guided() ? Math.min(t, pvMs - 0.01) : t;
        const st = stepAt(fw, position - pass * passMs, bm);
        if (st.serial !== fwSerial) {
          fwSerial = st.serial; const sp = fw.steps[st.index];
          fwView.show(sp, Math.min(1400, sp.dur * bm * 0.85));
          mat.hint(fwZone, sp.zone); fwZone = sp.zone;
          task.textContent = sp.text;
          narrate();
          paintDemo();
        }
      } else {
        const b = Math.floor((t - pass * passMs) / bm);
        if (b !== beat) { beat = b; hi(d, pat(d)[b % pat(d).length], b, glide(bm)); }
      }
      setArc(1 - t / pvMs);
      // odpočet začne, až dozní věty (nic se neusekne); nejvýš 7 s navíc
      if (peek || demo) { if (t >= pvMs) enter('preview', true, slow, true); } // ukázka z pauzy i z katalogu se opakuje, dokud ji hráč nezavře; odpočet nespouští
      else if (t >= pvMs && (!voiceBusy() || t >= pvMs + 7000)) enter('countdown');
    } else if (phase === 'countdown') {
      const n = 3 - Math.floor(t / 1000);
      if (n !== cdLast && n >= 1) { cdLast = n; flash(String(n)); say(`countdown_${n}`, { kind: 'urgent' }); }
      if (n < 1) { flash('HRAJ'); sayGroup('go', { kind: 'urgent' }); enter('play'); }
    } else if (phase === 'play') {
      const total = d.durationSec * 1000;
      const bms = beatMs(d, tempoMul);
      const b = Math.floor(t / bms);
      if (b !== beat) {
        beat = b; const z = pat(d)[b % pat(d).length];
        const key = hi(d, z, b, glide(bms));
        dot.animate && dot.animate([{ transform: 'scale(1.9)', opacity: 1 }, { transform: 'scale(1)', opacity: 0.8 }], { duration: Math.min(300, bms * 0.7), easing: 'ease-out' });
        // hlášek je málo: jedna pochvala někde uprostřed a "už jen chvilku" před koncem, jinak jen povely
        const frac = t / total;
        const canPraise = bms >= 600; // u rychlých cviků pochvaly nepřerušují hlášení zón
        if (!said.almost && total - t <= 6000 && total >= 35000) { said.almost = true; sayGroup("almost", { kind: "phrase" }); }
        else if (canPraise && said.praise < 1 && frac >= 0.4 && Math.random() < 0.4) { said.praise++; sayGroup("praise", { kind: "phrase" }); }
        else if (key) say(key);
      }
      big.textContent = Math.max(0, Math.ceil((total - t) / 1000)); setArc(1 - t / total); setSeg(t / total);
      if (t >= total) enter('rest');
    } else if (phase === 'rest') {
      const total = REST_SEC * 1000;
      big.textContent = Math.max(0, Math.ceil((total - t) / 1000)); setArc(1 - t / total);
      if (!said.next && workout[idx + 1] && idx + 2 >= workout.length && total - t <= 4800) { said.next = true; sayGroup('last'); } // oznámí se jen poslední cvik
      if (t >= total || !workout[idx + 1]) {
        if (!workout[idx + 1]) return finish();
        idx++; enter('preview');
      }
    }
  }

  function finish(aborted = false) {
    document.removeEventListener('visibilitychange', onHide);
    clearInterval(timer); stopMusic(); if (aborted) stopVoice(); // dohrávající věta se na konci tréninku nesmí useknout
    go('result', { profile, workout, done, aborted, mat: matCfg }, { replace: true });
  }

  // Konec ukázky z katalogu: zastaví časovač a vrátí řízení katalogu (ten obnoví výběr, posun i fokus).
  function closeDemo() {
    silence();
    document.removeEventListener('visibilitychange', onHide);
    clearInterval(timer);
    demo.close();
  }

  // „Ukaž mi cvik“ z pauzy: uloží stav tréninku (fázi, čas, úder, vzhled) a pustí ukázku téhož cviku s pokyny.
  // Trénink mezitím stojí: čas, hotové cviky ani hlášky se nemění. Zpět do pauzy i Pokračovat stav vrátí (endPeek).
  function showDrill() {
    if (!paused || peek) return;
    const snap = { phase, t, beat, cdLast, curPass, wf, slow, fw, fwSerial, fwZone, hold, pill: pillState, task: task.textContent, big: big.textContent,
      arc: arc.getAttribute('stroke-dashoffset'), segs: segFill.map((f) => f.style.width), hint: hint.textContent, ctl: ctl.style.display, holdLabel: bHold.textContent };
    if (overlay) { overlay.remove(); overlay = null; }
    peek = snap; paused = false; last = performance.now();
    pk.style.display = 'flex'; hint.style.display = window.innerWidth < 1000 ? 'none' : ''; // na telefonu nápověda ustoupí tlačítkům
    onBack(() => setPaused(true, true));
    enter('preview', true, false);
    if (tv) tvFocus(); else el.focus({ preventScroll: true });
  }
  function endPeek() {
    const s = peek; peek = null;
    tvRow.style.display = 'none';
    fwView.hide(); mat.reset();
    ({ phase, t, beat, cdLast, curPass, wf, slow, fw, fwSerial, fwZone, hold } = s);
    setPill(s.pill.text, s.pill.strong); task.textContent = s.task; big.textContent = s.big; arc.setAttribute('stroke-dashoffset', s.arc);
    segFill.forEach((f, i) => { f.style.width = s.segs[i]; });
    bSkip.style.display = canSkip() ? '' : 'none';
    hint.textContent = s.hint; hint.style.display = ''; ctl.style.display = s.ctl; pk.style.display = 'none'; bHold.textContent = s.holdLabel;
    // podložka se vrátí do stavu před ukázkou: při hře se znovu nakreslí poslední úder (bez hlasu), ukázka před cvikem se dokreslí sama
    const d = drill();
    if (phase === 'play' && beat >= 0) hi(d, pat(d)[beat % pat(d).length], beat, 0);
    else if (phase === 'preview') { if (fw) fwSerial = -1; else beat = -1; }
  }

  function setPaused(p, quiet = false) {
    silence();
    const fromPeek = !!peek;
    if (peek) endPeek();
    paused = p;
    paintVoice();
    if (overlay) { overlay.remove(); overlay = null; }
    if (!p) { last = performance.now(); onBack(togglePauseMenu); resumeMusic(); sayGroup('resume'); return; } // hudba mohla ztichnout odchodem na pozadí
    if (!quiet && !fromPeek) sayGroup('pause', { kind: 'urgent' });
    overlay = h('div', 'absolute inset-0 flex flex-col items-center justify-center gap-8');
    overlay.style.cssText += ';background:rgba(0,0,0,.82);z-index:10;backdrop-filter:blur(10px)';
    const tt = h('div', 'title', 'Pauza');
    const row = h('div', 'flex gap-8');
    row.style.cssText += `;flex-wrap:wrap;justify-content:center;padding:0 ${u(2)}`;
    const show = btn('Ukaž mi cvik', 'btn', showDrill);
    const go1 = btn(`${icon('play')}Pokračovat`, 'btn-primary', () => setPaused(false), { auto: true });
    const stop = btn(`${icon('stop')}Ukončit`, 'btn', () => finish(true));
    // hudbu jde vypnout přímo tady, bez cesty do nastavení pro rodiče; volba se uloží i pro příští tréninky
    const mus = btn('', 'btn', async () => {
      let s; try { s = await settings.load(); } catch (e) { s = { ...settings.defaults, volMusic: getVolume('music') }; }
      const patch = musicTogglePatch({ ...s, volMusic: getVolume('music') });
      setVolume('music', patch.volMusic); paintMus();
      try { await settings.save(patch); } catch (e) { /* bez databáze platí aspoň do konce tréninku */ }
    });
    const paintMus = () => { mus.textContent = getVolume('music') > 0 ? 'Hudba: zapnuto' : 'Hudba: vypnuto'; };
    paintMus();
    row.append(go1, show);
    if (canSkip()) row.append(btn('Přeskočit ukázku', 'btn', () => { setPaused(false); skipPreview(); }));
    row.append(mus, stop); overlay.append(tt, row); el.appendChild(overlay);
    overlay.addEventListener('click', (e) => e.stopPropagation());
    go1.focus();
    onBack(() => setPaused(false));
  }
  function togglePauseMenu() { setPaused(true); }

  // Aplikace zmizela na pozadí (jiná aplikace, zamčený displej, jiná záložka): trénink se sám pozastaví a ztichne,
  // aby neběžel naprázdno. Po návratu čeká na „Pokračovat“ a do té doby zůstává ticho (hudbu pustí až setPaused(false)).
  function onHide() {
    if (!el.isConnected) return document.removeEventListener('visibilitychange', onHide); // obrazovku mezitím nahradila jiná
    if (demo) {
      if (document.hidden) silence(); else narrate();
      return;
    }
    if (document.hidden) { if (!paused) setPaused(true, true); stopVoice(); pauseMusic(); }
  }
  document.addEventListener('visibilitychange', onHide);

  // OK (Enter) mimo tlačítka = pauza; ovladač nemá žádný fokusovaný prvek, ale tělo reaguje
  el.tabIndex = 0;
  el.addEventListener('keydown', (e) => {
    if (tvDemo()) { // televize v ukázce: šipky jen přesouvají výběr mezi třemi tlačítky, OK stiskne vybrané (držené OK se neopakuje)
      const at = tvBtns.indexOf(tvSel && tvBtns.includes(document.activeElement) ? document.activeElement : tvSel);
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); tvFocus(tvBtns[Math.max(0, Math.min(2, (at < 0 ? 1 : at) + (e.key === 'ArrowLeft' ? -1 : 1)))]); }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') e.preventDefault();
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) { if (at < 0) tvFocus(); else tvBtns[at].click(); } }
      else if (e.key === '0' && canSpeak()) { e.preventDefault(); if (!e.repeat) toggleInstructions(); }
      return;
    }
    if (demo && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); if (!e.repeat) closeDemo(); } // držené OK z katalogu ukázku hned nezavře
    else if ((e.key === 'Enter' || e.key === ' ') && !paused) { e.preventDefault(); setPaused(true); }
    else if (e.key === '0' && !paused && phase === 'preview' && guided() && canSpeak()) {
      e.preventDefault();
      if (!e.repeat) toggleInstructions();
    }
    else if (e.key === 'ArrowUp' && !paused && phase === 'preview') { e.preventDefault(); enter('preview', true); }
    else if ((fwActive() || demo) && e.key === 'ArrowLeft') { e.preventDefault(); demoReplay(); }
    else if (fwActive() && e.key === 'ArrowDown') { e.preventDefault(); demoHold(); }
    else if (fwActive() && e.key === 'ArrowRight') { e.preventDefault(); demoStep(); }
    else if (demo && e.key.startsWith('Arrow')) e.preventDefault(); // šipky nesmí přesunout fokus na katalog pod ukázkou
  });
  hint.style.cursor = 'pointer';
  hint.addEventListener('click', (e) => { if (phase === 'preview' && !paused && !tvDemo()) { e.stopPropagation(); enter('preview', true); } });
  el.addEventListener('click', () => { if (!paused && !demo && !tvDemo()) setPaused(true); }); // v ukázce z katalogu klepnutí nic nezavírá, k tomu je tlačítko

  onBack(demo ? closeDemo : togglePauseMenu);
  const timer = setInterval(() => {
    const now = performance.now(); const dt = now - last; last = now;
    if (!paused && !(demo && document.hidden)) step(Math.min(dt, 250));
  }, 80);
  if (demo) { // jen ukázka: bez hudby, bez postupu tréninku a časovače
    segs.style.visibility = 'hidden'; ring.style.visibility = 'hidden';
    if (window.innerWidth < 1000) hint.style.display = 'none'; // na telefonu nápověda ustoupí tlačítkům
    enter('preview', true, false);
  } else { playMusic('bg_main'); enter('preview'); }
  setTimeout(() => { if (tv && demo) tvFocus(); else el.focus({ preventScroll: true }); }, 0);
  return el;
}
