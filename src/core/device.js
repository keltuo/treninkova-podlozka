// Druh zařízení, který je potřeba znát hned (bez čekání): běží aplikace na televizi?
// Zjišťuje se jednou při startu z nativního doplňku AppInfo (src/core/update.js); do té doby platí „ne“.
import { installedInfo } from './update.js';

let tv = false;
export const isTv = () => tv;

/** Zavolá se při startu aplikace. V prohlížeči jde televizi pro zkoušení zapnout adresou s ?tv=1. */
export async function detectDevice() {
  try { const i = await installedInfo(); tv = !!(i && i.tv); } catch (e) { tv = false; }
  try { if (new URLSearchParams(window.location.search).get('tv') === '1') tv = true; } catch (e) { /* bez okna (testy) */ }
  return tv;
}
