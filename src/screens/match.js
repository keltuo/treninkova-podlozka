import { createMatView } from '../ui/MatView.js';
import { h, btn, u, icon, jerseyEl } from '../ui/dom.js';
import { say, sayGroup, sfx, stopVoice, voiceBusy } from '../core/audio.js';
import { getProfile, listProfiles, saveProfile, profileLevel } from '../domain/profiles.js';
import { allDrills, beatMs, tempoFor, drillType } from '../domain/trainer.js';
import { saveRecord, openPack } from '../domain/extras.js';
import { ROUNDS, ROUND_SEC, TIMED_SEC, PREP_SEC, ARM_MS, FAST_SEC, MID_SEC, SELF_POINTS, roundPoints, maxRoundPoints, phasesFor, pickZones, matchScore, matchXp, hitRate, recordNote, repetitionHint } from '../domain/match.js';
import { getMat, patternFor } from '../config/mats.js';
import { settings } from '../storage/index.js';
import { setAwake } from '../core/wake.js';
import { drillDiagram } from '../ui/DrillDiagram.js';
import { showCardReveal } from '../ui/CardReveal.js';
import { applyTheme, getTeam } from '../ui/theme.js';
import player from './player.js';

// Zápas: samostatný režim mimo trénink. Kola (5× číslo podle hlasu), Na čas (jeden cvik 30 s, počet opakování = rekord) nebo obojí.
// Hraje jeden hráč, nebo se dva střídají (kamarád); oba mají stejná čísla i stejný cvik. Vyhrává víc bodů.
// Před každou částí je obrazovka s úkolem a bodováním, po „Jsem připraven“ 5 s přípravy mimo měřený čas.
// Pravidla (body, limity, losování) jsou v src/domain/match.js.
const MODES = [['rounds', 'Kola', 'Trenér zavolá číslo, trefíš ho míčem.'], ['timed', 'Na čas', 'Jeden cvik 30 sekund, počítají se opakování.'], ['combo', 'Kombinace', 'Nejdřív kola, potom cvik na čas. Body se sčítají.']];
const NUM = (n) => String(n).replace('.', ',');

export default function match({ profileId }, { go, back, onBack }) {
  const el = h('section', 'screen');
  el.style.cssText += `;overflow:hidden;gap:${u(1.4)}`;
  el.tabIndex = -1;
  let alive = true;
  let epoch = 0;        // roste s každou novou obrazovkou; opožděné věci ze staré (karta po výsledku) se podle něj zahodí
  let playing = false;  // běží zápas: Zpět a odchod na pozadí znamenají pauzu, ne odchod
  let pausedAt = 0; let pausedSum = 0; let pauseBox = null; let reCall = null;
  let demoEl = null;
  const timers = [];
  // herní čas: při pauze stojí, takže limity kol, odpočet i 30 s cviku počkají
  const now = () => (pausedAt || performance.now()) - pausedSum;
  const sleep = (ms) => new Promise((res) => { const t0 = now(); const tm = setInterval(() => { if (!alive || now() - t0 >= ms) { clearInterval(tm); res(); } }, 40); timers.push(tm); });
  const leave = () => { alive = false; playing = false; timers.forEach(clearInterval); stopVoice(); document.removeEventListener('visibilitychange', onHide); back(); };
  onBack(leave);
  const reset = (gap = 1.4) => { epoch++; timers.splice(0).forEach(clearInterval); el.replaceChildren(); el.style.gap = u(gap); pauseBox = null; };
  const btnBig = (label, fn, auto = true) => { const b = btn(label, 'btn-primary', fn, { auto }); b.style.minHeight = u(6); b.style.fontSize = u(2.3); return b; };
  // držené OK (opakované keydown) nesmí nic potvrzovat: jinak by jedním stiskem proletěl úvod i první kolo
  el.addEventListener('keydown', (e) => { if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); });

  // Překryv (pauza, karta odměny) nesmí pustit ovladač ani dotyk na obrazovku pod sebou: její prvky dostanou inert
  // (src/core/focus.js je pak přeskakuje) a vrácená funkce je zase uvolní. Prvky, které inert měly už předtím, si ho nechají.
  const shield = () => {
    const kids = [...el.children].filter((k) => !k.hasAttribute('inert'));
    kids.forEach((k) => k.setAttribute('inert', ''));
    return () => kids.forEach((k) => k.removeAttribute('inert'));
  };
  // pojistka pro prohlížeče bez inert a pro klávesnici: během pauzy projde jen klik uvnitř okna pauzy
  el.addEventListener('click', (e) => { if (pausedAt && pauseBox && !pauseBox.contains(e.target)) { e.stopPropagation(); e.preventDefault(); } }, true);
  const pauseBtn = () => { const b = btn('Pauza', 'btn', () => pause()); b.style.cssText += `;min-height:max(34px, ${u(4.2)});min-width:0;font-size:${u(1.5)};padding:0 ${u(1.6)}`; return b; };

  // ---------- pauza: tlačítko Pauza, Zpět během zápasu, odchod aplikace na pozadí ----------
  function pause() {
    if (!playing || pausedAt || demoEl || !alive) return;
    pausedAt = performance.now(); stopVoice();
    const prevFocus = document.activeElement;
    const unshield = shield();
    const box = h('div', 'flex flex-col items-center'); pauseBox = box;
    box.style.cssText = `position:absolute;inset:0;z-index:20;justify-content:center;gap:${u(2)};background:rgba(0,0,0,.88);backdrop-filter:blur(10px)`;
    const row = h('div', 'flex'); row.style.cssText = `gap:${u(2)};flex-wrap:wrap;justify-content:center`;
    const resume = () => {
      if (!pausedAt) return;
      pausedSum += performance.now() - pausedAt; pausedAt = 0; box.remove(); pauseBox = null; unshield();
      onBack(pause);
      if (prevFocus && prevFocus.isConnected && el.contains(prevFocus)) prevFocus.focus({ preventScroll: true }); else el.focus({ preventScroll: true });
      if (reCall) reCall(); // povel, který pauza přerušila, zazní znovu
    };
    const cont = btnBig(`${icon('play')}Pokračovat`, resume);
    const end = btn(`${icon('stop')}Ukončit zápas`, 'btn', () => leave()); end.style.minHeight = u(6);
    row.append(cont, end);
    const note = h('div', 'muted', 'Čas stojí. Když zápas ukončíš, výsledek se neuloží.'); note.style.fontSize = u(1.7);
    box.append(h('div', 'title', 'Pauza'), note, row);
    el.appendChild(box); cont.focus();
    onBack(resume);
  }
  function onHide() {
    if (!el.isConnected) return document.removeEventListener('visibilitychange', onHide);
    if (document.hidden) pause();
  }
  document.addEventListener('visibilitychange', onHide);

  (async () => {
    const me = await getProfile(profileId);
    if (!me) return go('profiles', {}, { replace: true });
    applyTheme(getTeam(me.team));
    const s = await settings.load();
    const mat = getMat(s.matId);
    const others = (await listProfiles()).filter((p) => p.id !== me.id);
    const zoneIds = mat.zones.map((z) => z.id).filter((id) => id !== 1);
    let mode = 'combo'; let friend = null; let judge = 'self';

    // ---------- nastavení ----------
    const setup = () => {
      playing = false; onBack(leave);
      setAwake(false); // v nabídce může displej zhasnout
      reset(1.3);
      const ttl = h('div', 'title', 'Co si <span class="accent">zahrajeme</span>?'); ttl.style.fontSize = u(3.2);
      el.append(h('div', 'eyebrow', 'Zápas'), ttl);
      const modeRow = h('div', 'flex'); modeRow.style.gap = u(1.6);
      const modeBtns = MODES.map(([id, name, desc]) => {
        const b = btn('', 'card', () => { mode = id; paint(); });
        b.style.cssText += `;width:${u(27)};padding:${u(1.3)} ${u(1.6)};display:flex;flex-direction:column;gap:${u(0.5)};min-height:${u(10.5)}`;
        b.innerHTML = `<div style="font-weight:800;font-size:${u(2.4)};letter-spacing:-0.03em">${name}</div><div style="font-size:${u(1.45)};color:var(--c-mute);line-height:1.3">${desc}</div>`;
        modeRow.append(b); return [id, b];
      });
      const small = (b) => { b.style.cssText += `;min-height:${u(4.8)};font-size:${u(1.7)};padding:0 ${u(2)}`; return b; };
      const who = h('div', 'flex flex-wrap items-center justify-center'); who.style.gap = u(1.2);
      const whoBtns = [[null, 'Hraju sám'], ...others.map((p) => [p, `S kamarádem: ${p.name}`])].map(([p, label]) => {
        const b = small(btn(label, 'btn', () => { friend = p; paint(); }));
        who.append(b); return [p, b];
      });
      // kdo potvrzuje zásahy v Kolech: bez rozhodčího se nepočítá čas (hráč musí k ovladači dojít), s rozhodčím jsou body za rychlost
      const jdgLabel = h('div', 'eyebrow');
      const jdg = h('div', 'flex flex-wrap items-center justify-center'); jdg.style.gap = u(1.2);
      const jdgBtns = [['self', 'Potvrzuju si sám'], ['ref', 'Mám rozhodčího']].map(([id, label]) => {
        const b = small(btn(label, 'btn', () => { judge = id; paint(); }));
        jdg.append(b); return [id, b];
      });
      const jdgNote = h('div', 'muted'); jdgNote.style.cssText = `font-size:${u(1.5)};text-align:center;max-width:${u(80)};line-height:1.3`;
      const mark = (b, on) => { b.style.borderColor = on ? 'var(--c-sun)' : ''; b.style.background = on ? 'rgba(var(--acc-rgb),.22)' : ''; };
      const paint = () => {
        modeBtns.forEach(([id, b]) => { const on = id === mode; b.style.borderColor = on ? 'var(--c-sun)' : ''; b.style.background = on ? 'linear-gradient(160deg,rgba(var(--acc-rgb),.28),rgba(var(--acc-rgb),.06))' : ''; });
        whoBtns.forEach(([p, b]) => mark(b, p === friend));
        jdgBtns.forEach(([id, b]) => mark(b, id === judge));
        const rounds = mode !== 'timed';
        jdgLabel.style.display = jdgNote.style.display = rounds ? '' : 'none';
        jdg.style.display = rounds && !friend ? 'flex' : 'none';
        jdgLabel.textContent = 'Kdo potvrzuje zásahy';
        jdgNote.textContent = friend ? 'Ve dvou potvrzuje zásahy soupeř. Body jsou za rychlost a oba dostanete stejná čísla.'
          : judge === 'ref' ? 'Rozhodčí (rodič, kamarád) drží ovladač. Čím rychlejší zásah, tím víc bodů.'
            : 'Zásah si potvrdíš sám u ovladače. Čas se nepočítá, hodnotí se jen přesnost.';
      };
      paint();
      const play = btnBig(`${icon('play')}Hrát`, () => run(), false);
      const bk = btn(`${icon('back')}Zpět`, 'btn', () => leave()); bk.style.minHeight = u(5.4);
      const bot = h('div', 'flex'); bot.style.gap = u(2); bot.append(bk, play);
      el.append(modeRow, h('div', 'eyebrow', 'Kdo hraje'), who, jdgLabel, jdg, jdgNote, bot);
      modeBtns[MODES.findIndex(([id]) => id === mode)][1].focus();
    };

    // ---------- úvod před částí: kdo hraje, co se bude dít, jak se boduje, kdo potvrzuje ----------
    const intro = (r, phase, plan, multi) => new Promise((res) => {
      reset(1.1);
      const ref = plan.judge === 'ref';
      const head = h('div', 'flex items-center'); head.style.gap = u(1.6);
      const names = h('div', 'flex flex-col');
      const nm = h('div', 'title', phase === 'rounds' ? `Kola · <span class="accent">${r.p.name}</span>` : `Na čas · <span class="accent">${r.p.name}</span>`); nm.style.fontSize = u(3);
      names.append(h('div', 'eyebrow', `${multi ? 'Na řadě' : 'Připrav se'}${plan.mode === 'combo' ? ` · část ${phase === 'rounds' ? 1 : 2} ze 2` : ''}`), nm);
      head.append(jerseyEl(r.p, 5.6), names);
      const card = h('div', 'card'); card.style.cssText += `;cursor:default;display:flex;gap:${u(2)};align-items:center;padding:${u(1.4)} ${u(2)};max-width:${u(98)};min-height:0`;
      const list = h('div', 'flex flex-col'); list.style.cssText = `gap:${u(0.7)};font-size:${u(1.65)};line-height:1.3;min-width:0;text-align:left`;
      const line = (t, strong) => { const d = h('div', '', t); if (strong) d.style.cssText = `font-weight:800;font-size:${u(2.1)};letter-spacing:-0.02em`; list.append(d); };
      const acts = h('div', 'flex'); acts.style.cssText = `gap:${u(2)};flex-wrap:wrap;justify-content:center`;
      if (phase === 'rounds') {
        line(`${ROUNDS} kol: trenér zavolá číslo`, true);
        line('Doveď míč na zavolané číslo a vrať ho zpátky na střed podložky.');
        if (ref) {
          line(`Zásah potvrzuje ${multi ? 'soupeř' : 'rozhodčí'} tlačítkem Trefil, minutí tlačítkem Minul.`);
          line(`Body za rychlost: do ${NUM(FAST_SEC)} s jsou 3 body, do ${MID_SEC} s 2 body, do ${ROUND_SEC} s 1 bod. Po ${ROUND_SEC} sekundách kolo končí bez bodu.`);
        } else {
          line('Zásah si potvrdíš sám: po pokusu dojdi k ovladači a zvol Trefil nebo Minul.');
          line(`Čas se nepočítá. Trefa jsou ${SELF_POINTS} body, minutí 0.`);
        }
      } else {
        const d = plan.drill; const prev = (r.p.records || {})[d.id] || 0;
        const dg = drillDiagram(d, mat); dg.style.cssText += `;width:${u(26)};flex:none`;
        card.append(dg);
        line(d.name, true);
        if (d.info) line(d.info);
        line(repetitionHint(patternFor(d, mat)));
        line(`Cvik trvá ${TIMED_SEC} sekund. Opakování si počítej; počet potom zadá ${ref ? (multi ? 'soupeř' : 'rozhodčí') : 'hráč nebo rodič'}. Každé opakování je 1 bod.`);
        line(prev ? `Tvůj rekord: ${prev} opakování.` : 'Tenhle cvik ještě nemáš změřený.');
        const tryBtn = btn(`${icon('play')}Vyzkoušet cvik`, 'btn', () => openDemo(r, d, tryBtn)); tryBtn.style.cssText += `;min-height:${u(6)};font-size:${u(1.9)}`;
        acts.append(tryBtn);
        say(`task_${d.id}`, { kind: 'phrase' });
      }
      card.append(list);
      const note = h('div', 'muted', `Po stisku máš ${PREP_SEC} sekund na přípravu. Čas se začne měřit až po startu.`); note.style.fontSize = u(1.5);
      const ready = btnBig(`${icon('play')}Jsem připraven`, () => { stopVoice(); res(); });
      acts.append(ready, pauseBtn());
      el.append(head, card, note, acts);
      ready.focus();
    });

    // „Vyzkoušet cvik“ z úvodu: stejná ukázka jako v katalogu (animace i hlas trenéra), skóre ani čas zápasu se nemění
    function openDemo(r, d, trigger) {
      if (demoEl) return;
      stopVoice();
      const kids = [...el.children]; const shown = kids.map((k) => k.style.display);
      const close = () => {
        if (!demoEl) return;
        demoEl.remove(); demoEl = null;
        kids.forEach((k, i) => { k.style.display = shown[i]; });
        onBack(pause);
        (trigger.isConnected ? trigger : el).focus({ preventScroll: true });
      };
      demoEl = player({ profile: r.p, workout: [d], mat, tempoMul: tempoFor(s, profileLevel(r.p).level), demo: { close } }, { go, onBack });
      kids.forEach((k) => { k.style.display = 'none'; });
      el.append(demoEl);
      demoEl.focus({ preventScroll: true });
    }

    // ---------- příprava: 5 s mimo měřený čas, hlasový odpočet a start ----------
    const prep = async (hud) => {
      hud.say.style.color = '#fff'; hud.say.style.fontSize = u(8); hud.say.textContent = 'Připrav se';
      await sleep((PREP_SEC - 3) * 1000);
      hud.say.style.fontSize = u(14);
      for (let n = 3; n >= 1 && alive; n--) { hud.say.textContent = String(n); say(`countdown_${n}`, { kind: 'urgent' }); await sleep(1000); }
      if (!alive) return;
      hud.say.textContent = 'HRAJ!'; sayGroup('go', { kind: 'urgent' });
      const ep = epoch; setTimeout(() => { if (ep === epoch && hud.say.textContent === 'HRAJ!') hud.say.textContent = ''; }, 900);
    };
    // povel musí být slyšet: než zazní, počká se na doznění předchozí věty (pochvala, „hraj“), nejdéle 2,5 s
    const quiet = async (maxMs = 2500) => { const t0 = now(); while (alive && voiceBusy() && now() - t0 < maxMs) await sleep(80); };

    // ---------- kola: číslo podle hlasu ----------
    const roundsPhase = async (r, hud, plan) => {
      const ref = plan.judge === 'ref'; const mv = hud.mv; const marks = [];
      const arm = (on) => { hud.armed = on; [hud.hit, hud.miss].forEach((b) => { b.style.opacity = on ? 1 : 0.4; }); };
      const head = (i) => { hud.round.textContent = `Kolo ${i} z ${ROUNDS}  ${marks.join(' ')}${'· '.repeat(ROUNDS - marks.length)}`.trim(); };
      for (let i = 1; i <= ROUNDS && alive; i++) {
        const z = plan.zones[i - 1];
        arm(false); head(i);
        await quiet();
        if (!alive) return;
        hud.say.textContent = '';
        mv.reset(); mv.highlight(z, undefined, 220); mv.hint(1, z);
        reCall = () => say(`zone_${z}`, { kind: 'urgent' }); reCall();
        const pts = await new Promise((res) => {
          const t0 = now(); let doneRound = false;
          const fin = (v) => { if (doneRound) return; doneRound = true; clearInterval(tm); reCall = null; arm(false); res(v); };
          const tm = setInterval(() => {
            const e = (now() - t0) / 1000;
            if (!hud.armed && !doneRound && e * 1000 >= ARM_MS) arm(true);
            if (ref) {
              hud.bar.style.width = `${Math.max(0, 100 - (e / ROUND_SEC) * 100)}%`;
              hud.clock.textContent = `${Math.max(0, Math.ceil(ROUND_SEC - e))} s · teď za ${roundPoints(e, 'ref')} b.`;
              if (e >= ROUND_SEC) fin(0);
            } else { hud.bar.style.width = '100%'; hud.clock.textContent = 'bez limitu'; }
          }, 80); timers.push(tm);
          // tlačítka reagují až chvíli po povelu a jen jednou; při pauze vůbec
          hud.hit.onclick = () => { if (hud.armed && !pausedAt) fin(roundPoints((now() - t0) / 1000, plan.judge)); };
          hud.miss.onclick = () => { if (hud.armed && !pausedAt) fin(0); };
        });
        if (!alive) return;
        r.points += pts; r.rounds += pts > 0 ? 1 : 0; marks.push(pts > 0 ? '✓' : '✕');
        head(i);
        hud.score.textContent = `${r.points} / ${maxRoundPoints(plan.judge)} b.`; hud.clock.textContent = `${r.rounds} z ${i} zásahů`;
        hud.say.style.fontSize = u(9);
        hud.say.textContent = pts === 3 ? 'Střela! +3' : pts === 2 ? (ref ? 'Pěkné! +2' : 'Trefa! +2') : pts === 1 ? 'Povedlo se! +1' : 'Příště to vyjde';
        hud.say.style.color = pts ? 'var(--c-sun)' : 'var(--c-mute)';
        if (pts) { sfx('success'); if (Math.random() < 0.5) sayGroup('praise', { kind: 'phrase' }); }
        await sleep(1500);
      }
      hud.hit.onclick = null; hud.miss.onclick = null;
    };

    // ---------- na čas: jeden cvik 30 s ----------
    const timedPhase = async (r, drill, level, hud) => {
      const mv = hud.mv;
      const tempo = tempoFor(s, level);
      const pt = patternFor(drill, mat); const bms = beatMs(drill, tempo);
      await new Promise((res) => {
        const t0 = now(); let b = -1;
        const tm = setInterval(() => {
          const t = now() - t0; const k = t / (TIMED_SEC * 1000);
          hud.bar.style.width = `${Math.max(0, 100 - k * 100)}%`;
          hud.score.textContent = `${Math.max(0, Math.ceil(TIMED_SEC - t / 1000))} s`;
          const nb = Math.floor(t / bms);
          if (nb !== b && !pausedAt) { b = nb; const z = pt[b % pt.length]; if (drillType(drill) === 'jump') { const sd = drill.sides || ['left', 'right']; mv.jump(sd[b % sd.length], 200); mv.hintSide(sd[(b + 1) % sd.length]); } else { mv.highlight(z, drill.foot === 'both' ? undefined : drill.foot, 160); mv.hint(z, pt.length > 1 ? pt[(b + 1) % pt.length] : null); } }
          if (k >= 1) { clearInterval(tm); res(); }
        }, 60); timers.push(tm);
      });
      if (!alive) return;
      hud.say.textContent = ''; sfx('success'); mv.reset();
      // počet opakování zadá rozhodčí, rodič nebo hráč
      await new Promise((res) => {
        const box = h('div', 'flex flex-col items-center'); box.style.cssText = `position:absolute;inset:0;z-index:5;justify-content:center;gap:${u(1.4)};background:rgba(0,0,0,.85);backdrop-filter:blur(8px)`;
        let n = 0;
        const val = h('div', 'font-extrabold', '0'); val.style.cssText = `font-size:${u(12)};letter-spacing:-0.05em;color:var(--c-sun);line-height:1`;
        const row = h('div', 'flex'); row.style.gap = u(1.2);
        [['−5', -5], ['−1', -1], ['+1', 1], ['+5', 5]].forEach(([t, d], i) => {
          const b = btn(t, 'btn', () => { n = Math.max(0, n + d); val.textContent = String(n); }, { auto: i === 2 });
          b.style.cssText += `;min-width:${u(10)};min-height:${u(6.4)}`; row.append(b);
        });
        const ok = btnBig(`${icon('check')}Hotovo`, () => { r.count = n; box.remove(); res(); }, false);
        const ttl = h('div', 'title', 'Kolik <span class="accent">opakování</span>?'); ttl.style.fontSize = u(3.2);
        box.append(h('div', 'eyebrow', `${r.p.name} · ${drill.name}`), ttl, val, row, ok);
        el.appendChild(box); row.children[2].focus();
      });
    };

    // ---------- HUD (společný pro obě části): hráč, průběh, skóre, čas ----------
    const buildHud = (r, phase, plan) => {
      reset(1);
      const top = h('div', 'w-full flex items-center justify-between');
      const left = h('div', 'flex items-center'); left.style.gap = u(1.6);
      left.append(jerseyEl(r.p, 5.4));
      const t = h('div', 'flex flex-col'); const round = h('div', 'eyebrow'); const nm = h('div', '', r.p.name);
      nm.style.cssText = `font-weight:800;font-size:${u(2.8)};letter-spacing:-0.03em`; t.append(round, nm); left.append(t);
      const right = h('div', 'flex flex-col'); right.style.cssText = 'align-items:flex-end';
      const score = h('div', 'font-extrabold'); score.style.cssText = `font-size:${u(4.2)};letter-spacing:-0.04em;color:var(--c-sun);line-height:1.05`;
      const clock = h('div', 'eyebrow');
      right.append(score, clock);
      const rightRow = h('div', 'flex items-center'); rightRow.style.gap = u(1.6);
      rightRow.append(pauseBtn(), right);
      top.append(left, rightRow);
      const barWrap = h('div', ''); barWrap.style.cssText = `width:100%;height:${u(1)};background:rgba(255,255,255,.1);border-radius:99px;overflow:hidden;flex:none`;
      const bar = h('div', ''); bar.style.cssText = 'width:100%;height:100%;border-radius:99px;background:linear-gradient(90deg,var(--c-sun),var(--acc-soft))'; barWrap.append(bar);
      const mid = h('div', 'w-full'); mid.style.cssText = 'flex:1;min-height:0;position:relative';
      const mv = createMatView({ mat }); mv.el.style.cssText = 'width:100%;height:100%'; mid.append(mv.el);
      const sayEl = h('div', ''); sayEl.style.cssText = `position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;pointer-events:none;font-weight:800;font-size:${u(14)};letter-spacing:-0.05em;color:#fff;text-shadow:0 0 ${u(5)} rgba(var(--acc-rgb),.7),0 ${u(.6)} ${u(3)} rgba(0,0,0,.8)`;
      mid.append(sayEl);
      el.append(top, barWrap, mid);
      const hud = { round, score, clock, bar, say: sayEl, mv, armed: false };
      if (phase === 'rounds') {
        round.textContent = `Kolo 1 z ${ROUNDS}`; score.textContent = `${r.points} / ${maxRoundPoints(plan.judge)} b.`; clock.textContent = plan.judge === 'ref' ? `limit ${ROUND_SEC} s` : 'bez limitu';
        const row = h('div', 'flex'); row.style.gap = u(2);
        hud.hit = btn(`${icon('check')}Trefil`, 'btn-primary', () => {}, { auto: true });
        hud.miss = btn('Minul', 'btn', () => {});
        [hud.hit, hud.miss].forEach((b) => { b.style.minHeight = u(6.2); b.style.minWidth = u(22); b.style.fontSize = u(2.3); b.style.opacity = 0.4; });
        row.append(hud.hit, hud.miss); el.append(row); hud.hit.focus();
      } else {
        round.textContent = `Na čas · ${plan.drill.name}`; score.textContent = `${TIMED_SEC} s`;
        clock.textContent = plan.mode === 'combo' ? `Kola: ${r.points} / ${maxRoundPoints(plan.judge)} b.` : 'počítej opakování';
        el.focus({ preventScroll: true });
      }
      return hud;
    };

    // ---------- celý zápas ----------
    // plan = zadání zápasu (režim, kdo potvrzuje, hráči, čísla pro Kola, cvik na čas); odveta ho použije znovu beze změny
    const run = async (again) => {
      const ids = again ? again.ids : [me.id, ...(friend ? [friend.id] : [])];
      const players = [];
      for (const id of ids) players.push(id === me.id ? me : await getProfile(id));
      let plan = again;
      if (!plan) {
        const level = Math.max(...players.map((p) => profileLevel(p).level));
        let drill = null;
        if (mode !== 'rounds') {
          const pool = allDrills().filter((d) => drillType(d) === 'ball' && d.level <= Math.min(4, Math.ceil(level / 2) + 1) && patternFor(d, mat));
          drill = pool[Math.floor(Math.random() * pool.length)];
        }
        plan = { mode, judge: ids.length > 1 ? 'ref' : judge, ids, zones: mode === 'timed' ? [] : pickZones(zoneIds), drill };
      }
      plan = { ...plan, settled: false };
      const multi = players.length > 1;
      const results = players.map((p) => ({ p, points: 0, rounds: 0, count: 0, record: false, prev: 0 }));
      setAwake(true); // během hry displej nezhasne; uvolní se na výsledku, v nabídce a při odchodu (router)
      playing = true; pausedAt = 0; onBack(pause);
      for (const r of results) {
        for (const phase of phasesFor(plan.mode)) {
          if (!alive) return;
          await intro(r, phase, plan, multi);
          if (!alive) return;
          const hud = buildHud(r, phase, plan);
          await prep(hud);
          if (!alive) return;
          if (phase === 'rounds') await roundsPhase(r, hud, plan);
          else await timedPhase(r, plan.drill, profileLevel(r.p).level, hud);
        }
      }
      if (!alive) return;
      await finish(results, plan);
    };

    // ---------- výsledek ----------
    const finish = async (results, plan) => {
      if (plan.settled) return; // XP, rekord, výhra i karta se za jeden zápas připíšou jen jednou
      plan.settled = true;
      playing = false; onBack(leave);
      setAwake(false);
      const { mode: m, drill } = plan;
      for (const r of results) {
        r.score = matchScore(m, r.points, r.count);
        r.xp = matchXp(r.score);
        r.p.xp = (r.p.xp || 0) + r.xp; r.p.matches = (r.p.matches || 0) + 1;
        if (drill && m !== 'rounds') { r.prev = (r.p.records || {})[drill.id] || 0; r.record = await saveRecord(r.p, drill.id, r.count); }
      }
      const best = Math.max(...results.map((r) => r.score));
      const winners = results.filter((r) => r.score === best);
      const winner = results.length > 1 && winners.length === 1 ? winners[0] : null;
      if (winner) winner.p.matchWins = (winner.p.matchWins || 0) + 1;
      for (const r of results) await saveProfile(r.p);
      // karta pro vítěze (nebo pro hráče, který hrál sám) se přidělí hned; ukáže se s krátkým zpožděním, nebo při odchodu z výsledku
      const prize = winner ? winner.p : results.length === 1 ? results[0].p : null;
      const pack = prize ? await openPack(prize) : null;
      if (!alive) return;
      reset(1.4);
      const ep = epoch;
      sfx('confetti'); sayGroup(winner || results.length === 1 ? 'end' : 'half', { kind: 'phrase' });
      const ttl = h('div', 'title', results.length === 1 ? 'Výborně<span class="accent">!</span>' : winner ? `Vyhrává <span class="accent">${winner.p.name}</span>` : '<span class="accent">Remíza</span>'); ttl.style.fontSize = u(3.4);
      el.append(h('div', 'eyebrow', 'Konec zápasu'), ttl);
      const row = h('div', 'flex'); row.style.cssText = `gap:${u(2.4)};min-height:0`;
      for (const r of results) {
        const c = h('div', 'card flex flex-col items-center'); c.style.cssText += `;cursor:default;gap:${u(0.5)};padding:${u(1.4)} ${u(2.4)};min-width:${u(30)};${r === winner ? 'border-color:var(--c-sun)' : ''}`;
        const who = h('div', 'flex items-center'); who.style.gap = u(1.2);
        const nm = h('div', '', r.p.name); nm.style.cssText = `font-weight:800;font-size:${u(2.2)}`;
        who.append(jerseyEl(r.p, 4.6), nm);
        const big = h('div', '', `${r.score} b.`); big.style.cssText = `font-weight:800;font-size:${u(5.4)};line-height:1;letter-spacing:-0.05em;color:var(--c-sun)`;
        c.append(who, big);
        const info = (t, strong) => { const d = h('div', strong ? '' : 'muted', t); d.style.cssText = `font-size:${u(1.55)};text-align:center${strong ? ';font-weight:800;color:var(--c-sun)' : ''}`; c.append(d); };
        // výsledky po částech: Kola (zásahy, úspěšnost, body), Na čas (opakování a porovnání s rekordem)
        if (m !== 'timed') info(`Kola ${plan.judge === 'ref' ? 's rozhodčím' : 'bez rozhodčího'}: ${r.rounds} z ${ROUNDS} zásahů · ${hitRate(r.rounds)} % · ${r.points} z ${maxRoundPoints(plan.judge)} b.`);
        if (m !== 'rounds') { info(`Na čas: ${r.count} opakování · ${r.count} b.`); info(recordNote(r.count, r.prev), r.record); }
        info(`+${r.xp} XP`);
        row.append(c);
      }
      let revealTimer = null; let revealed = !pack;
      // pod kartou odměny nesmí jít ovládat tlačítka výsledku (Odveta, Domů): do „Super“ jsou inert
      const reveal = (then) => { revealed = true; clearTimeout(revealTimer); const un = shield(); showCardReveal(el, pack, () => { un(); then(); }); };
      // odchod z výsledku dřív, než se karta ukázala: nejdřív karta, potom teprve další obrazovka (nic nepřekryje novou nabídku)
      const leaveTo = (fn) => () => { if (revealed) fn(); else reveal(fn); };
      const acts = h('div', 'flex'); acts.style.cssText = `gap:${u(1.6)};flex-wrap:wrap;justify-content:center`;
      const rematch = btn(`${icon('play')}Odveta`, 'btn', leaveTo(() => run(plan)));
      const fresh = btn('Nový zápas', 'btn', leaveTo(() => setup()));
      const home = btn(`${icon('home')}Domů`, 'btn-primary', leaveTo(() => go('home', { profileId: me.id }, { replace: true })), { auto: true });
      [rematch, fresh, home].forEach((b) => { b.style.minHeight = u(5.8); b.style.fontSize = u(2); });
      const same = h('div', 'muted', m === 'rounds' ? 'Odveta: stejná čísla ve stejném pořadí.' : m === 'timed' ? `Odveta: znovu cvik ${drill.name}.` : `Odveta: stejná čísla a znovu cvik ${drill.name}.`); same.style.fontSize = u(1.4);
      acts.append(rematch, fresh, home); el.append(row, acts, same); home.focus();
      if (pack) revealTimer = setTimeout(() => { if (alive && ep === epoch && !revealed) reveal(() => home.focus()); }, 1600);
    };

    setup();
  })();
  return el;
}
