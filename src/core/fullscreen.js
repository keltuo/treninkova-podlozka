// Celá obrazovka v prohlížeči: schová lištu s adresou a záložky. V aplikaci pro Android a v nainstalované webové
// aplikaci (PWA) už celá obrazovka je, tam se tlačítko nenabízí; stejně tak v prohlížečích, které to neumějí (iPhone).
import { Capacitor } from '@capacitor/core';

const doc = () => (typeof document !== 'undefined' ? document : null);

/** Má smysl tlačítko ukazovat? env je jen pro testy. */
export function canFullscreen(env = {}) {
  const d = env.doc !== undefined ? env.doc : doc();
  const native = env.native !== undefined ? env.native : Capacitor.isNativePlatform();
  const standalone = env.standalone !== undefined ? env.standalone
    : typeof matchMedia === 'function' && (matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches);
  return !native && !standalone && !!d && !!d.fullscreenEnabled && typeof d.documentElement.requestFullscreen === 'function';
}

export const isFullscreen = (d = doc()) => !!(d && d.fullscreenElement);

/** Zapne nebo vypne celou obrazovku; odmítnutí prohlížečem se tiše přejde. */
export async function toggleFullscreen(d = doc()) {
  try {
    if (isFullscreen(d)) await d.exitFullscreen(); else await d.documentElement.requestFullscreen({ navigationUI: 'hide' });
  } catch (e) { /* prohlížeč nepovolil */ }
  return isFullscreen(d);
}
