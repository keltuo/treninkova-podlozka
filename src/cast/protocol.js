// Zprávy mezi tabletem (ovladač) a televizí (obrazovka) při castování. Postup hráče zůstává na tabletu;
// televize dostane jen to, co potřebuje k odcvičení jednoho tréninku, a vrátí, kolik cviků se stihlo.
//
// tablet -> TV:  start { profile, drills, matId, matVariant, tempoMul, audio } · pause · resume · slow · stop · reset
// TV -> tablet:  state { idx, total, name, phase, paused, done } · finished { done, aborted } · idle
import { allDrills } from '../domain/trainer.js';
import { getMat } from '../config/mats.js';

export const NAMESPACE = 'urn:x-cast:cz.kufi.fotbal';
export const PROTOCOL = 1;

// z profilu jen to, co je vidět na obrazovce (dres, jméno) a co řídí trénink (silnější noha)
const PROFILE_FIELDS = ['id', 'name', 'avatar', 'color', 'color2', 'jersey', 'team', 'hand', 'face', 'isGuest']; // bez fotky: zpráva smí mít nejvýš 64 kB
const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj[k] !== undefined && obj[k] !== null).map((k) => [k, obj[k]]));

/** Zpráva, kterou tablet spustí trénink na televizi. */
export function buildStart({ profile, workout, mat, tempoMul = 1 }, settings = {}) {
  return {
    type: 'start', v: PROTOCOL,
    profile: pick(profile, PROFILE_FIELDS),
    drills: workout.map((d) => d.id),
    matId: mat.id, matVariant: mat.activeVariant || null,
    tempoMul,
    audio: pick(settings, ['volVoice', 'volSfx', 'volMusic', 'voiceMode', 'voiceStyle']),
  };
}

/** Televize: ze zprávy start sestaví parametry přehrávače. Vrací null, když zpráva nedává smysl. */
export function readStart(msg) {
  if (!msg || msg.type !== 'start' || !msg.profile || !Array.isArray(msg.drills)) return null;
  const byId = Object.fromEntries(allDrills().map((d) => [d.id, d]));
  const workout = msg.drills.map((id) => byId[id]).filter(Boolean);
  if (!workout.length) return null;
  const tempo = Number(msg.tempoMul);
  return {
    profile: { name: 'Hráč', hand: 'right', ...msg.profile },
    workout,
    mat: getMat(msg.matId, msg.matVariant || undefined),
    tempoMul: tempo > 0.3 && tempo < 3 ? tempo : 1,
    audio: msg.audio && typeof msg.audio === 'object' ? msg.audio : {},
  };
}

export const stateMsg = (s) => ({ type: 'state', v: PROTOCOL, idx: s.idx, total: s.total, name: s.name, phase: s.phase, paused: !!s.paused, done: s.done || 0 });
export const finishedMsg = (done, aborted) => ({ type: 'finished', v: PROTOCOL, done, aborted: !!aborted });
export const COMMANDS = ['pause', 'resume', 'slow', 'stop', 'reset'];

/** Zprávy chodí jako text nebo objekt (podle zařízení); vrací objekt, nebo null. */
export function decode(data) {
  let m = data;
  if (typeof m === 'string') { try { m = JSON.parse(m); } catch (e) { return null; } }
  return m && typeof m === 'object' && typeof m.type === 'string' ? m : null;
}
