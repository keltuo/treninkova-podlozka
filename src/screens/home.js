import { h, btn, u, jerseyEl, icon } from '../ui/dom.js';
import { getProfile, listHistory, profileLevel } from '../domain/profiles.js';
import { buildWorkout, tempoFor } from '../domain/trainer.js';
import { settings } from '../storage/index.js';
import { say, sayGroup, sfx, stopVoice } from '../core/audio.js';
import { getMat } from '../config/mats.js';
import { applyTheme, getTeam, teamLogo } from '../ui/theme.js';
import { candidates, focusEl } from '../core/focus.js';
import { preferNext } from '../core/focusPrefer.js';
import { nextXpReward } from '../domain/rewards.js';
import { weekOf, WEEK_GOAL, weekGoalLabel, challengeOf, challengeDone, completeChallenge, CHALLENGE_XP, launch, challengeSeconds, challengeTimerAt, clock } from '../domain/extras.js';

// Domů: hráč, hodnost a postup nahoře, jedno velké tlačítko „Trénink“, pod ním tři jednoduché dlaždice.
export default function home({ profileId }, { go, back, onBack }) {
  const el = h('section', 'screen');
  el.style.gap = u(1.4);
  (async () => {
    const p = await getProfile(profileId);
    if (!p) return go('profiles', {}, { replace: true });
    const lv = profileLevel(p);
    const team = getTeam(p.team);
    applyTheme(team);

    // hlavička: dres + jméno + hodnost + postup
    const top = h('div', 'flex items-center gap-6');
    top.append(jerseyEl(p, 11));
    const info = h('div', 'flex flex-col gap-2 items-start');
    const nameRow = h('div', 'flex items-center gap-4');
    nameRow.append(h('div', 'title', p.name));
    if (team) nameRow.append(teamLogo(team, u(5)));
    info.append(h('div', 'eyebrow', `Level ${lv.level} · ${lv.rank}`), nameRow);
    const bar = h('div', '');
    bar.style.cssText = `width:${u(34)};height:${u(1.1)};background:rgba(255,255,255,.1);border-radius:99px;overflow:hidden`;
    bar.innerHTML = `<div style="width:0%;height:100%;border-radius:99px;background:linear-gradient(90deg,var(--c-sun),var(--acc-soft));box-shadow:0 0 12px rgba(var(--acc-rgb),.55)"></div>`;
    const xpt = h('div', 'muted');
    xpt.style.fontSize = u(1.7);
    // XP, lišta i zbývající body se kreslí z jednoho místa, aby po splnění výzvy dne neukazovaly starý stav
    const paintXp = () => {
      const nx = nextXpReward(p.xp || 0);
      bar.firstChild.style.width = `${nx ? Math.round(nx.progress * 100) : 100}%`;
      xpt.textContent = nx ? `${p.xp || 0} XP · ${nx.reward.name} za ${nx.remaining} XP` : `${p.xp || 0} XP · všechny odměny za XP máš`;
    };
    paintXp();
    info.append(bar, xpt);
    top.append(info);

    const start = btn(`${icon('play')}Trénink`, 'btn-primary', async () => {
      const s = await settings.load();
      sayGroup('welcome');
      const mat = getMat(s.matId);
      // historie hráče: co cvičil naposledy, se losuje méně
      const workout = buildWorkout(s.workoutMin, lv.level, mat, s.difficulty, p.hand || 'right', { history: await listHistory(p.id) });
      if (workout.length) launch(go, p, { profile: p, mat, workout, tempoMul: tempoFor(s, lv.level) });
    }, { auto: true });
    start.style.cssText += `;font-size:${u(3.6)};min-width:${u(30)};min-height:${u(8.4)}`;

    // tři dlaždice
    const row = h('div', 'flex'); row.style.gap = u(1.6);
    const tile = (ic, label, fn) => {
      const b = btn('', 'card flex flex-col items-center justify-center gap-2', fn);
      b.style.cssText += `;width:${u(11.6)};min-width:0;min-height:0;padding:${u(1)} ${u(0.5)}`;
      b.innerHTML = `<div style="width:${u(5)};height:${u(5)};border-radius:${u(1.3)};display:flex;align-items:center;justify-content:center;font-size:${u(2.7)};color:var(--c-sun);background:linear-gradient(150deg,rgba(var(--acc-rgb),.30),rgba(var(--acc-rgb),.07));border:1px solid rgba(var(--acc-rgb),.38);box-shadow:0 0 ${u(1.6)} rgba(var(--acc-rgb),.18), inset 0 1px 0 rgba(255,255,255,.18)">${icon(ic)}</div><div style="font-weight:600;font-size:${u(1.6)}">${label}</div>`;
      return b;
    };
    row.append(
      tile('grid', 'Cviky', () => go('drills', { profileId: p.id })),
      tile('swords', 'Zápas', () => go('match', { profileId: p.id })),
      tile('list', 'Moje', () => go('myWorkouts', { profileId: p.id })),
      tile('cards', 'Karty', () => go('cards', { profileId: p.id })),
      tile('trophy', 'Odměny', () => go('rewards', { profileId: p.id })),
      tile('levels', 'Úrovně', () => go('levels', { profileId: p.id })),
      tile('profile', 'Profil', () => go('createProfile', { editId: p.id, initial: p, returnTo: 'home' })),
    );

    const hist0 = await listHistory(p.id);
    const week = weekOf(hist0);
    // karta týdne otevírá Můj pokrok (měsíční přehled)
    const wk = btn('', 'card', () => go('progress', { profileId: p.id })); wk.setAttribute('aria-label', 'Můj pokrok');
    wk.style.cssText += `;display:flex;align-items:center;gap:${u(0.8)};padding:${u(0.8)} ${u(1.4)};border-radius:var(--r-btn)`;
    const wl = h('div', 'flex flex-col'); wl.style.cssText = `text-align:left;gap:${u(0.3)};min-width:${u(9)}`;
    const nW = week.filter((d) => d.trained).length;
    wl.append(h('div', 'eyebrow', 'Tento týden'), h('div', '', `<span style="color:var(--c-sun);font-weight:800">${nW}</span> ${weekGoalLabel(WEEK_GOAL)}`));
    wl.lastChild.style.cssText = `font-weight:700;font-size:${u(1.8)}`;
    wk.append(wl);
    week.forEach((d) => { const c = h('div', ''); c.style.cssText = `display:flex;flex-direction:column;align-items:center;gap:${u(0.2)};width:${u(6)};padding:${u(0.4)} 0;border-radius:var(--r-sm);${d.today ? 'border:1px solid var(--c-sun);background:rgba(var(--acc-rgb),.12)' : 'border:1px solid transparent'};${d.future ? 'opacity:.45' : ''}`; c.innerHTML = `<div style="font-size:${u(1.2)};font-weight:700;color:var(--c-mute);letter-spacing:.08em">${d.label}</div><div style="font-size:${u(1.6)};font-weight:700">${d.num}.${d.month}.</div><div style="font-size:${u(2.4)};display:flex;color:${d.trained ? 'var(--c-sun)' : 'rgba(255,255,255,.22)'};${d.trained ? 'filter:drop-shadow(0 0 8px rgba(var(--acc-rgb),.6))' : ''}">${icon(d.trained ? 'star' : 'starO')}</div>`; wk.append(c); });
    // Výzva dne: klepnutí jen otevře detail; splnění se zapíše až po potvrzení, aby si ji hráč neodklikl omylem
    const ch = btn('', 'card', () => { if (!challengeDone(p)) openChallenge(); });
    const openChallenge = () => {
      const others = [...el.children];
      others.forEach((n) => { n.inert = true; });
      const box = h('div', 'absolute inset-0 flex flex-col items-center justify-center');
      box.style.cssText += `;z-index:30;gap:${u(2)};padding:${u(4)};text-align:center;background:rgba(0,0,0,.92);backdrop-filter:blur(8px)`;
      const eb = h('div', 'eyebrow', `Výzva dne · +${CHALLENGE_XP} XP`); eb.style.color = 'var(--c-sun)';
      const tt = h('div', 'title'); tt.textContent = challengeOf(); tt.style.cssText += `;font-size:${u(3.6)};max-width:${u(70)}`;
      const note = h('div', 'muted', 'Splň výzvu a potom to potvrď.'); note.style.fontSize = u(2);
      let tick = null; // běžící časovač výzvy
      const close = () => { clearInterval(tick); box.remove(); others.forEach((n) => { n.inert = false; }); onBack(back); ch.focus(); };
      const opened = Date.now();
      const yes = btn(`${icon('check')}Splnil jsem`, 'btn-primary', async () => {
        if (Date.now() - opened < 600) return; // druhé klepnutí hned po otevření není potvrzení
        if (await completeChallenge(p)) { paintCh(); paintXp(); sayGroup('praise', { kind: 'phrase' }); }
        close();
      });
      const no = btn(`${icon('back')}Zpět`, 'btn', close);
      const acts = h('div', 'flex'); acts.style.gap = u(2); acts.append(yes, no);
      box.append(eb, tt, note);

      // Výzva na čas: odpočet s pěti sekundami na přípravu. Splnění hráč potvrzuje sám, časovač je jen pomůcka.
      const sec = challengeSeconds(challengeOf());
      let timerBtn = null;
      if (sec) {
        const face = h('div', '', clock(sec));
        face.style.cssText = `font-weight:800;font-size:${u(9)};letter-spacing:-0.04em;line-height:1;font-variant-numeric:tabular-nums;color:#fff`;
        const phase = h('div', 'eyebrow', `${sec} sekund`); phase.style.fontSize = u(1.8);
        const reset = () => { clearInterval(tick); tick = null; face.textContent = clock(sec); face.style.color = '#fff'; phase.textContent = `${sec} sekund`; timerBtn.innerHTML = `${icon('play')}Spustit časovač`; };
        const startTimer = () => {
          const t0 = performance.now(); let last = '';
          timerBtn.innerHTML = `${icon('stop')}Zastavit`;
          tick = setInterval(() => {
            if (!box.isConnected) return clearInterval(tick); // obrazovku mezitím nahradila jiná
            const s = challengeTimerAt(performance.now() - t0, sec);
            const key = `${s.phase}${s.count}`;
            if (key !== last) { // jednou za sekundu: číslo, nápis a zvuk, aby hráč mohl sledovat míč a ne displej
              const first = last && !last.startsWith('run') && s.phase === 'run';
              last = key;
              face.textContent = s.phase === 'prep' ? String(s.count) : clock(s.count);
              face.style.color = s.phase === 'prep' ? 'var(--c-sun)' : '#fff';
              phase.textContent = s.text;
              if (s.phase === 'prep' && s.count <= 3) say(`countdown_${s.count}`, { kind: 'urgent' });
              else if (s.phase === 'prep') sfx('click');
              if (first) sayGroup('go', { kind: 'urgent' });
              if (s.phase === 'done') { clearInterval(tick); tick = null; sfx('success'); timerBtn.innerHTML = `${icon('play')}Znovu`; yes.focus(); }
            }
          }, 100);
        };
        timerBtn = btn('', 'btn', () => { if (tick) { stopVoice(); reset(); } else { reset(); startTimer(); } });
        reset();
        box.append(face, phase);
        acts.prepend(timerBtn);
      }
      box.append(acts); el.appendChild(box);
      onBack(close); (timerBtn || yes).focus();
    };
    ch.style.cssText += `;text-align:left;display:flex;flex-direction:column;gap:${u(0.5)};padding:${u(0.9)} ${u(1.4)};border-radius:var(--r-btn);width:${u(30)};min-width:0`;
    const paintCh = () => { const dn = challengeDone(p); ch.style.borderColor = dn ? 'var(--c-sun)' : ''; ch.innerHTML = `<div class="eyebrow" style="color:var(--c-sun)">Výzva dne · ${dn ? 'splněno' : `+${CHALLENGE_XP} XP`}</div><div style="font-weight:700;font-size:${u(1.45)};line-height:1.25">${challengeOf()}</div><div style="font-size:${u(1.3)};color:var(--c-mute)">${dn ? 'Skvělé, zítra bude nová výzva' : 'Klepni a potvrď, až ji splníš'}</div>`; };
    paintCh();
    const mid2 = h('div', 'flex items-stretch'); mid2.style.gap = u(1.6); mid2.append(wk, ch);

    // poslední trénink (jedna řádka) + přepnutí hráče v rohu
    const last = hist0[0];
    const hist = h('div', 'muted', last
      ? `Naposledy ${new Date(last.date).toLocaleDateString('cs-CZ')} · ${Math.round(last.durationSec / 6) / 10} min · <span style="color:var(--c-sun)">+${last.xp} XP</span>`
      : 'Ještě bez tréninku. Pojďme na první!');
    hist.style.fontSize = u(1.8);

    const sw = btn(`${icon('users')}Hráči`, 'btn', () => go('profiles', {}, { replace: true }));
    sw.style.cssText += `;position:absolute;top:${u(2.6)};left:${u(3)};min-height:${u(5)};min-width:0;font-size:${u(1.8)};padding:0 ${u(2.2)}`;

    el.append(sw, top, start, mid2, row, hist);
    // Ovladač: z Tréninku dolů na kartu týdne (ne na dlaždici pod středem), z ní zpět nahoru na Trénink
    // a mezi kartou týdne a Výzvou dne vodorovně; z Výzvy dne nahoru taky na Trénink (obecně by skočila na kartu týdne). Ostatní směry (dolní řada, Hráči) řeší obecné hledání.
    const prefer = [[start, 'ArrowDown', wk], [wk, 'ArrowUp', start], [wk, 'ArrowRight', ch], [ch, 'ArrowLeft', wk], [ch, 'ArrowUp', start]];
    el.addEventListener('keydown', (e) => {
      if (e.defaultPrevented) return;
      const to = preferNext(prefer, document.activeElement, e.key, candidates());
      if (to) { e.preventDefault(); focusEl(to); }
    });
    start.focus();
  })();
  return el;
}
