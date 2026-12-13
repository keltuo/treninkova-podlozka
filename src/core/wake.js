// Obrazovka nesmí při tréninku zhasnout: hráč se zařízení několik minut nedotkne.
// V Android aplikaci to drží nativní plugin KeepAwake (android/.../KeepAwakePlugin.java), v prohlížeči Screen Wake Lock API.
import { Capacitor, registerPlugin } from '@capacitor/core';

const native = Capacitor.isNativePlatform() ? registerPlugin('KeepAwake') : null;
let wanted = false;
let lock = null;

async function acquire() {
  if (!wanted || lock || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
  try {
    const l = await navigator.wakeLock.request('screen');
    if (!wanted) { l.release().catch(() => {}); return; } // mezitím se odešlo z tréninku
    lock = l;
    l.addEventListener('release', () => { if (lock === l) lock = null; });
  } catch (e) { /* prohlížeč zámek nepovolil (úsporný režim apod.) */ }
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
