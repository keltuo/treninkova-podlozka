// Spojení tabletu s televizí. Dvě provedení se stejným rozhraním:
//   google   = Google Cast (tablet: Web Sender SDK v Chromu, televize: Web Receiver SDK v Chromecastu / Google TV)
//   loopback = dvě záložky jednoho prohlížeče přes BroadcastChannel; jen pro vývoj a zkoušení bez televize:
//              televize = adresa s ?cast&castdev, tablet = adresa s ?castdev
//
// Ovladač (tablet):   { init(onChange), request(), end(), send(msg), onMessage(fn), state: { available, connected, device } }
// Obrazovka (TV):     { init(), send(msg), onMessage(fn), onSenders(fn), stop() }
import { NAMESPACE, decode } from './protocol.js';

const loadScript = (src) => new Promise((resolve, reject) => {
  const s = document.createElement('script');
  s.src = src; s.async = true; s.onload = resolve; s.onerror = () => reject(new Error(`Nelze načíst ${src}`));
  document.head.appendChild(s);
});

// ---------- Google Cast: tablet ----------
export function googleSender(appId) {
  const state = { available: false, connected: false, device: '' };
  const handlers = new Set();
  let changed = () => {};
  let listening = null; // relace, na které už visí posluchač zpráv
  const ctx = () => window.cast.framework.CastContext.getInstance();
  const session = () => ctx().getCurrentSession();
  const attach = () => {
    const s = session();
    if (!s || s === listening) return;
    listening = s;
    s.addMessageListener(NAMESPACE, (_ns, data) => { const m = decode(data); if (m) handlers.forEach((fn) => fn(m)); });
  };
  return {
    state,
    async init(onChange) {
      changed = onChange;
      // jinde než v Chromu se knihovna neozve vůbec, proto časový limit
      const ready = new Promise((resolve) => { window.__onGCastApiAvailable = (ok) => resolve(ok); setTimeout(() => resolve(false), 8000); });
      await loadScript('https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1');
      if (!(await ready)) return; // prohlížeč castování neumí (není to Chrome)
      const fw = window.cast.framework;
      ctx().setOptions({ receiverApplicationId: appId, autoJoinPolicy: window.chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED });
      const sync = () => {
        const cs = ctx().getCastState();
        state.available = cs !== fw.CastState.NO_DEVICES_AVAILABLE;
        state.connected = cs === fw.CastState.CONNECTED;
        const s = session();
        state.device = state.connected && s ? (s.getCastDevice().friendlyName || 'TV') : '';
        if (state.connected) attach(); else listening = null;
        changed();
      };
      ctx().addEventListener(fw.CastContextEventType.CAST_STATE_CHANGED, sync);
      ctx().addEventListener(fw.CastContextEventType.SESSION_STATE_CHANGED, sync);
      sync();
    },
    request: () => ctx().requestSession().catch(() => {}), // zavření výběru zařízení není chyba
    end: () => { const s = session(); if (s) s.endSession(true); },
    send: (msg) => { const s = session(); return s ? s.sendMessage(NAMESPACE, msg).catch(() => {}) : Promise.resolve(); },
    onMessage: (fn) => { handlers.add(fn); return () => handlers.delete(fn); },
  };
}

// ---------- Google Cast: televize ----------
export function googleReceiver() {
  const handlers = new Set();
  let sendersChanged = () => {};
  const ctx = () => window.cast.framework.CastReceiverContext.getInstance();
  return {
    async init() {
      await loadScript('https://www.gstatic.com/cast/sdk/libs/caf_receiver/v3/cast_receiver_framework.js');
      const sys = window.cast.framework.system;
      ctx().addCustomMessageListener(NAMESPACE, (e) => { const m = decode(e.data); if (m) handlers.forEach((fn) => fn(m)); });
      const count = () => sendersChanged(ctx().getSenders().length);
      ctx().addEventListener(sys.EventType.SENDER_CONNECTED, count);
      ctx().addEventListener(sys.EventType.SENDER_DISCONNECTED, count);
      // aplikace nepřehrává video, proto se nesmí sama ukončit pro „nečinnost“ přehrávače
      const options = new window.cast.framework.CastReceiverOptions();
      options.disableIdleTimeout = true;
      options.customNamespaces = { [NAMESPACE]: sys.MessageType.JSON };
      ctx().start(options);
    },
    send: (msg) => { try { ctx().sendCustomMessage(NAMESPACE, undefined, msg); } catch (e) { /* žádný ovladač není připojený */ } },
    onMessage: (fn) => { handlers.add(fn); return () => handlers.delete(fn); },
    onSenders: (fn) => { sendersChanged = fn; },
    stop: () => { try { ctx().stop(); } catch (e) { /* už ukončeno */ } },
  };
}

// ---------- vývojové spojení dvou záložek ----------
const CHANNEL = 'podlozka-cast-dev';
export function loopbackSender() {
  const state = { available: true, connected: false, device: '' };
  const handlers = new Set();
  let changed = () => {};
  const ch = new BroadcastChannel(CHANNEL);
  ch.onmessage = (e) => {
    const { from, sys, msg } = e.data || {};
    if (from !== 'tv') return;
    if (sys === 'here' && !state.connected && state.asking) { state.asking = false; state.connected = true; state.device = 'Zkušební TV'; ch.postMessage({ from: 'tablet', sys: 'joined' }); changed(); }
    else if (sys === 'bye' && state.connected) { state.connected = false; state.device = ''; changed(); }
    else if (msg && state.connected) { const m = decode(msg); if (m) handlers.forEach((fn) => fn(m)); }
  };
  return {
    state,
    async init(onChange) { changed = onChange; changed(); },
    request: () => { state.asking = true; ch.postMessage({ from: 'tablet', sys: 'who' }); },
    end: () => { if (!state.connected) return; ch.postMessage({ from: 'tablet', sys: 'left' }); state.connected = false; state.device = ''; changed(); },
    send: (msg) => { if (state.connected) ch.postMessage({ from: 'tablet', msg: JSON.stringify(msg) }); return Promise.resolve(); },
    onMessage: (fn) => { handlers.add(fn); return () => handlers.delete(fn); },
  };
}
export function loopbackReceiver() {
  const handlers = new Set();
  let sendersChanged = () => {};
  const ch = new BroadcastChannel(CHANNEL);
  ch.onmessage = (e) => {
    const { from, sys, msg } = e.data || {};
    if (from !== 'tablet') return;
    if (sys === 'who') ch.postMessage({ from: 'tv', sys: 'here' });
    else if (sys === 'joined') sendersChanged(1);
    else if (sys === 'left') sendersChanged(0);
    else if (msg) { const m = decode(msg); if (m) handlers.forEach((fn) => fn(m)); }
  };
  return {
    async init() { ch.postMessage({ from: 'tv', sys: 'here' }); },
    send: (msg) => ch.postMessage({ from: 'tv', msg: JSON.stringify(msg) }),
    onMessage: (fn) => { handlers.add(fn); return () => handlers.delete(fn); },
    onSenders: (fn) => { sendersChanged = fn; },
    stop: () => ch.postMessage({ from: 'tv', sys: 'bye' }),
  };
}
