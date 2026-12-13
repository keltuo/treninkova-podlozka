// Castování z pohledu tabletu: stav spojení s televizí a posílání zpráv. Obrazovky se ptají jen tady,
// o tom, jestli jde o Google Cast nebo vývojové spojení, nevědí.
import { Capacitor } from '@capacitor/core';
import config from '../config/cast.json';
import { googleSender, loopbackSender } from './transport.js';

let link = null;
const listeners = new Set();
let active = false;        // na tabletu je otevřený ovladač běžícího tréninku
let wasConnected = false;
const notify = () => {
  const now = castConnected();
  // nové spojení mimo trénink: co na televizi případně zbylo z dřívějška, se zahodí
  if (now && !wasConnected && !active) link.send({ type: 'reset' });
  wasConnected = now;
  listeners.forEach((fn) => { try { fn(); } catch (e) { /* obrazovka už neexistuje */ } });
};
/** Ovladač tréninku hlásí, že je otevřený (obnovené spojení pak trénink na televizi neruší). */
export const setCastActive = (on) => { active = !!on; };

export const castMode = () => new URLSearchParams(location.search).has('cast') || /CrKey/.test(navigator.userAgent); // tato stránka běží na televizi
export const castDev = () => new URLSearchParams(location.search).has('castdev');

/**
 * Zapne castování na tabletu. Bez ID aplikace z Google Cast konzole (src/config/cast.json) se nic nenačítá
 * a tlačítko se neukáže. V Android aplikaci to zatím nejde (webové castování umí jen prohlížeč Chrome).
 */
export async function initCastSender() {
  if (link || castMode()) return;
  try {
    if (castDev() && 'BroadcastChannel' in window) link = loopbackSender();
    else if (config.appId && !Capacitor.isNativePlatform() && window.isSecureContext) link = googleSender(config.appId);
    if (link) await link.init(notify);
  } catch (e) { link = null; notify(); } // bez internetu se knihovna nenačte: aplikace běží dál bez castování
}

export const castState = () => (link ? link.state : { available: false, connected: false, device: '' });
export const castConnected = () => castState().connected;
/** Zavolá fn při každé změně spojení; vrací funkci pro odhlášení. */
export const onCastChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const requestCast = () => link && link.request();
/** Obrazovka, na které má trénink běžet: při spojení s televizí ovladač, jinak přehrávač. */
export const trainingScreen = () => (castConnected() ? 'castRemote' : 'player');
export const endCast = () => link && link.end();
export const castSend = (msg) => (link ? link.send(msg) : Promise.resolve());
export const onCastMessage = (fn) => (link ? link.onMessage(fn) : () => {});
