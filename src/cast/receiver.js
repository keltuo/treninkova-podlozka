// Castování z pohledu televize: stránka běží v Chromecastu / Google TV a jen zobrazuje. Trénink jí pošle tablet,
// ona ho přehraje v běžném přehrávači a hlásí zpět průběh a výsledek. Nic neukládá.
import { googleReceiver, loopbackReceiver } from './transport.js';
import { readStart, stateMsg, finishedMsg } from './protocol.js';
import { setVolume, setVoiceMode, setVoiceStyle, stopVoice, stopMusic } from '../core/audio.js';
import { applyTheme, getTeam } from '../ui/theme.js';
import { castDev } from './sender.js';

/**
 * Řídí televizi. go = router; link = spojení (v testech falešné).
 * Vrací { handle(msg) } pro testy; zprávy jinak chodí ze spojení.
 */
export function createReceiver(go, link) {
  let controls = null;   // ovládání běžícího přehrávače (pause, resume, slow, stop)
  let running = false;
  let senders = 1;
  const idle = (note) => { controls = null; running = false; go('castIdle', { note }, { replace: true }); };
  const quitIfAlone = () => { if (!running && senders === 0) link.stop(); };

  const start = (msg) => {
    const p = readStart(msg);
    if (!p) return;
    if (running && controls) controls.dispose();
    const a = p.audio;
    if (a.volVoice != null) setVolume('voice', a.volVoice);
    if (a.volSfx != null) setVolume('sfx', a.volSfx);
    if (a.volMusic != null) setVolume('music', a.volMusic);
    if (a.voiceStyle) setVoiceStyle(a.voiceStyle);
    if (a.voiceMode) setVoiceMode(a.voiceMode);
    applyTheme(getTeam(p.profile.team));
    running = true;
    go('player', {
      profile: p.profile, workout: p.workout, mat: p.mat, tempoMul: p.tempoMul,
      cast: {
        bind: (c) => { controls = c; },
        onState: (s) => link.send(stateMsg(s)),
        onFinish: ({ done, aborted }) => {
          link.send(finishedMsg(done, aborted));
          idle(aborted ? 'Trénink ukončen. Výsledek je na tabletu.' : 'Hotovo! Výsledek je na tabletu.');
          quitIfAlone();
        },
      },
    }, { replace: true });
  };

  const handle = (msg) => {
    if (msg.type === 'start') return start(msg);
    if (msg.type === 'reset') { // ovladač se připojil mimo trénink: co běží, se zahodí
      if (running && controls) controls.dispose();
      stopVoice(); stopMusic();
      return idle();
    }
    if (!running || !controls) return;
    if (msg.type === 'pause') controls.pause();
    else if (msg.type === 'resume') controls.resume();
    else if (msg.type === 'slow') controls.slow();
    else if (msg.type === 'stop') controls.stop();
  };

  link.onMessage(handle);
  // když se tablet odpojí uprostřed tréninku, cvik se nechá doběhnout a pak se televize uvolní
  link.onSenders((n) => { senders = n; quitIfAlone(); });
  return { handle };
}

/** Spustí režim televize. */
export async function initReceiver(go) {
  document.documentElement.classList.add('cast');
  const link = castDev() && 'BroadcastChannel' in window ? loopbackReceiver() : googleReceiver();
  createReceiver(go, link);
  go('castIdle', {});
  await link.init();
}
