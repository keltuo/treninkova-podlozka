// Verze běžící aplikace. Hodnoty doplňuje build (vite.version.js); číslo verze je v package.json.
/* global __APP_VERSION__, __APP_COMMIT__, __APP_BUILT__ */
export const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '';
export const APP_COMMIT = typeof __APP_COMMIT__ === 'string' ? __APP_COMMIT__ : '';
export const APP_BUILT = typeof __APP_BUILT__ === 'string' ? __APP_BUILT__ : '';

/** „Verze 1.1.0 · sestaveno 13. 12. 2026 · 049f6b2“ (části, které build nezná, se vynechají). */
export function versionLabel(version = APP_VERSION, built = APP_BUILT, commit = APP_COMMIT) {
  const parts = [`Verze ${version || 'neznámá'}`];
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(built || '');
  if (m) parts.push(`sestaveno ${Number(m[3])}. ${Number(m[2])}. ${m[1]}`);
  if (commit) parts.push(commit);
  return parts.join(' · ');
}
