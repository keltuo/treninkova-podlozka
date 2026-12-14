// Aktualizace aplikace: čistá pravidla bez sítě a bez DOM (síť a úložiště jsou v src/core/update.js).
// Zdroj je poslední stabilní vydání oficiálního repozitáře na GitHubu (odpověď API releases/latest).
// Android: APK se nabídne, jen když ho jde bezpečně nainstalovat přes stávající aplikaci (stejný balíček a podpis, vyšší verze).
// Web: novou verzi poznáme podle čekajícího service workeru, ne podle GitHubu.

export const CHECK_MS = 24 * 60 * 60 * 1000;      // automatická kontrola nejvýše jednou denně
export const SNOOZE_MS = 3 * 24 * 60 * 60 * 1000; // „Připomenout později“: tečka u Rodičů na tři dny zmizí
export const APK_NAME = 'treninkova-podlozka.apk';

/** „1.5.0“ nebo „v1.5.0“ → [1, 5, 0]. Cokoli jiného (1.5.0-beta, 1.5, text) není stabilní verze → null. */
export function parseVersion(v) {
  const m = /^v?(\d{1,3})\.(\d{1,2})\.(\d{1,2})$/.exec(String(v == null ? '' : v).trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}
/** -1, 0, 1; neplatná verze je nižší než jakákoli platná. */
export function compareVersions(a, b) {
  const x = parseVersion(a); const y = parseVersion(b);
  if (!x || !y) return x ? 1 : y ? -1 : 0;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
  return 0;
}
/** Stejný výpočet jako android/app/build.gradle. */
export function versionCodeOf(v) { const p = parseVersion(v); return p ? p[0] * 10000 + p[1] * 100 + p[2] : 0; }

/** Strojový řádek, který CI připisuje do textu vydání: <!-- update: {"version":…,"versionCode":…,"applicationId":…,"variant":…,"signer":…} --> */
export function parseManifest(body) {
  const m = /<!--\s*update:\s*(\{[^>]*\})\s*-->/.exec(String(body || ''));
  if (!m) return null;
  let d; try { d = JSON.parse(m[1]); } catch (e) { return null; }
  if (!d || typeof d !== 'object') return null;
  const signer = String(d.signer || '').replace(/[^0-9a-fA-F]/g, '').toLowerCase();
  return {
    version: String(d.version || ''), versionCode: Number(d.versionCode) || 0, applicationId: String(d.applicationId || ''),
    variant: String(d.variant || ''), signer: signer.length === 64 ? signer : '',
  };
}

/** Stručné novinky pro rodiče: odrážky z textu vydání, bez nadpisů, odkazů a strojových řádků. */
export function briefNotes(body, maxLines = 5, maxLen = 160) {
  const out = [];
  for (const raw of String(body || '').replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!/^[-*•]\s+/.test(line)) continue;
    if (/full changelog|what's changed|https?:\/\/\S+\/compare\//i.test(line)) continue;
    let t = line.replace(/^[-*•]\s+/, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/<[^>]*>/g, '').replace(/\b(?:https?:\/\/|www\.)\S+/gi, '').replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim();
    t = t.replace(/\s+by @\S+ in \S+$/i, '');
    if (!t) continue;
    if (t.length > maxLen) t = `${t.slice(0, maxLen - 1).replace(/\s+\S*$/, '')}…`;
    out.push(t);
    if (out.length >= maxLines) break;
  }
  return out;
}

/**
 * Z odpovědi GitHub API vybere, co aplikace potřebuje. Vrací null, když vydání nejde použít:
 * koncept, předběžné (testovací) vydání, značka mimo vX.Y.Z, nebo odkazy mimo oficiální repozitář.
 */
export function releaseInfo(json, repo) {
  if (!json || typeof json !== 'object' || json.draft || json.prerelease) return null;
  const p = parseVersion(json.tag_name);
  if (!p || !/^v/.test(String(json.tag_name))) return null;
  const base = `https://github.com/${repo}/releases/`;
  // adresy se skládají z pevného repozitáře a ověřené značky, z odpovědi se žádná adresa nepřebírá
  const pageUrl = `${base}tag/${json.tag_name}`;
  const apk = (Array.isArray(json.assets) ? json.assets : []).find((a) => a && a.name === APK_NAME && a.state !== 'new'
    && typeof a.browser_download_url === 'string' && a.browser_download_url === `${base}download/${json.tag_name}/${APK_NAME}`);
  return {
    version: p.join('.'), pageUrl, apkUrl: apk ? apk.browser_download_url : null,
    notes: briefNotes(json.body), manifest: parseManifest(json.body), publishedAt: typeof json.published_at === 'string' ? json.published_at : '',
  };
}

/**
 * Smí se nabídnout stažení APK přes nainstalovanou aplikaci?
 * Je to předběžná kontrola kompatibility podle údajů z textu vydání, ne ověření staženého souboru:
 * to udělá Android při instalaci (jiný podpis nebo nižší verzi odmítne a stávající aplikaci nechá být).
 * installed = údaje z nativní části (AppInfo): { appId, versionCode, signer, debuggable }; null = neznáme (stará nativní část).
 * Vrací { ok: true } nebo { ok: false, reason }.
 */
export function apkOffer(release, installed) {
  if (!release || !release.apkUrl) return { ok: false, reason: 'no-apk' };
  const m = release.manifest;
  if (!m || m.version !== release.version || !m.signer || !m.applicationId) return { ok: false, reason: 'no-manifest' };
  if (m.variant !== 'release') return { ok: false, reason: 'debug-release' };
  if (!installed || !installed.signer) return { ok: false, reason: 'unknown-install' };
  if (installed.debuggable) return { ok: false, reason: 'debug-install' };
  if (installed.appId !== m.applicationId) return { ok: false, reason: 'other-app' };
  if (String(installed.signer).toLowerCase() !== m.signer) return { ok: false, reason: 'other-signer' };
  if (!(m.versionCode > (Number(installed.versionCode) || 0))) return { ok: false, reason: 'not-newer' };
  return { ok: true };
}

/** Vysvětlení pro rodiče, proč se APK nenabízí. Nikdy neradí aplikaci odinstalovat (přišla by o data). */
export const APK_REASONS = {
  'no-apk': 'U tohoto vydání zatím není instalační soubor. Zkuste to později.',
  'no-manifest': 'U tohoto vydání chybí údaje pro bezpečnou aktualizaci, proto ho aplikace sama nestahuje.',
  'debug-release': 'Vydání obsahuje jen zkušební sestavení, které nejde nainstalovat přes vaši aplikaci.',
  'unknown-install': 'Aplikace neumí ověřit, jestli jde nová verze nainstalovat přes tu stávající.',
  'debug-install': 'V zařízení je vývojové sestavení aplikace. To se aktualizuje ručně.',
  'other-app': 'Vydání patří k jiné aplikaci, než je tato.',
  'other-signer': 'Nová verze je podepsaná jiným klíčem než aplikace v tomto zařízení, takže ji přes ni nainstalovat nejde. Aplikaci neodinstalovávejte, přišli byste o data. Nejdřív si udělejte zálohu.',
  'not-newer': 'V zařízení už je stejná nebo novější verze.',
};

/** Je čas na automatickou kontrolu? */
export const dueForCheck = (checkedAt, now = Date.now()) => !(checkedAt > 0) || now - checkedAt >= CHECK_MS || now < checkedAt;

/**
 * Stav pro obrazovky. st = uložený stav ({ checkedAt, release, error, snooze }), current = verze běžící aplikace.
 *  available: je k dispozici novější stabilní vydání
 *  dot: má svítit tečka u tlačítka Rodiče (novinka, kterou rodič neodložil)
 */
export function updateView(st, current, now = Date.now()) {
  const release = st && st.release && parseVersion(st.release.version) ? st.release : null;
  const available = !!release && compareVersions(release.version, current) > 0;
  const sn = st && st.snooze;
  const snoozed = available && !!sn && sn.version === release.version && now < sn.until && now >= sn.until - SNOOZE_MS;
  return { available, release: available ? release : null, dot: available && !snoozed, snoozed, checkedAt: (st && st.checkedAt) || 0, error: (st && st.error) || null };
}

/** Odložení připomínky pro danou verzi. Novější vydání se ohlásí hned, odklad platí jen pro tuhle verzi. */
export const snoozeFor = (version, now = Date.now()) => ({ version, until: now + SNOOZE_MS });
