// Webová aplikace (PWA): registrace service workeru, aby šla aplikace nainstalovat a běžela bez internetu.
// Jen na webu přes HTTPS (nebo localhost). V Android aplikaci, při vývoji a při otevření ze souboru (file://) se nic neregistruje.
import { Capacitor } from '@capacitor/core';
import { setWebRegistration } from './update.js';

export function initPwa() {
  if (import.meta.env.DEV || Capacitor.isNativePlatform() || !('serviceWorker' in navigator) || !window.isSecureContext) return;

  // nainstalovaná aplikace: požádat prohlížeč, aby postup hráčů (IndexedDB) nemazal při nedostatku místa
  const installed = navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches);
  if (installed && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  const start = async () => {
    try {
      setWebRegistration(await navigator.serviceWorker.register('./sw.js')); // Rodiče → Aktualizace pozná čekající novou verzi
      const reg = await navigator.serviceWorker.ready;
      // hlasy Trenéra dotáhnout na pozadí, ať jde trénovat i offline; při zapnuté úspoře dat se uloží jen ty, které zazní
      const saveData = navigator.connection && navigator.connection.saveData;
      if (!saveData && reg.active) reg.active.postMessage({ type: 'warm', prefix: 'audio/voice/' });
    } catch (e) { /* bez service workeru aplikace běží dál, jen ne offline */ }
  };
  if (document.readyState === 'complete') start(); else window.addEventListener('load', start, { once: true });
}
