// Obrazovka nesmí při tréninku zhasnout: hráč se zařízení několik minut nedotkne.
// V Android aplikaci to drží nativní plugin KeepAwake (android/.../KeepAwakePlugin.java), v prohlížeči Screen Wake Lock API.
import { Capacitor, registerPlugin } from '@capacitor/core';

const native = Capacitor.isNativePlatform() ? registerPlugin('KeepAwake') : null;
let wanted = false;
let lock = null;
let asking = false; // žádost o zámek je na cestě; další se neposílá, jinak by jeden ze dvou zámků nikdo neuvolnil

async function acquire() {
  if (!wanted || lock || asking || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
  asking = true;
  let l = null;
  try { l = await navigator.wakeLock.request('screen'); } catch (e) { /* prohlížeč zámek nepovolil (úsporný režim apod.) */ }
  asking = false;
  if (!l) return;
  if (!wanted || lock) { l.release().catch(() => {}); return; } // mezitím se odešlo z tréninku
  lock = l;
  l.addEventListener('release', () => { if (lock === l) lock = null; });
}

/** Zapne nebo vypne držení rozsvícené obrazovky. */
export function setAwake(on) {
  if (on === wanted) return;
  wanted = on;
  if (native) { native.set({ on }).catch(() => {}); return; }
  if (on) acquire();
  else if (lock) { const l = lock; lock = null; l.release().catch(() => {}); }
}

// prohlížeč zámek sám uvolní, když se stránka skryje; po návratu se vezme znovu
if (!native) document.addEventListener('visibilitychange', acquire);
