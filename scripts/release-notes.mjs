// Text vydání na GitHubu: novinky dané verze z CHANGELOG.md a strojový řádek pro kontrolu aktualizací v aplikaci.
// Použití (CI, .github/workflows/android-release.yml): node scripts/release-notes.mjs <release|debug> <otisk SHA-256 podpisu>
// Řádek <!-- update: {...} --> čte src/domain/update.js (parseManifest); bez něj aplikace APK sama nenabídne.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Odstavec dané verze z CHANGELOG.md (bez nadpisu verze); prázdný text, když tam verze není. */
export function changelogSection(changelog, version) {
  const lines = changelog.split(/\r?\n/);
  const start = lines.findIndex((l) => new RegExp(`^## \\[?${version.replace(/\./g, '\\.')}\\]?(\\s|$)`).test(l));
  if (start < 0) return '';
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => /^## /.test(l));
  return (end < 0 ? rest : rest.slice(0, end)).join('\n').trim();
}

export function releaseBody({ changelog, version, versionCode, applicationId, variant, signer }) {
  const notes = changelogSection(changelog, version) || `Verze ${version}.`;
  const manifest = { version, versionCode, applicationId, variant, signer: String(signer || '').replace(/[^0-9a-fA-F]/g, '').toLowerCase() };
  const warn = variant === 'release' ? '' : '\n\n> Zkušební sestavení podepsané náhodným klíčem. Nejde nainstalovat přes dříve nainstalovanou aplikaci.';
  return `${notes}${warn}\n\n<!-- update: ${JSON.stringify(manifest)} -->\n`;
}

/**
 * Kontrola údajů přečtených ze skutečného APK proti zdrojům; vrací seznam chyb (prázdný = v pořádku).
 * apk = { signer, applicationId, versionCode, versionName }, expect = { version, applicationId }, ref = značka (tag), pokud se vydává.
 */
export function verifyApk(apk, expect, ref = '') {
  const errs = [];
  const [a, b, c] = String(expect.version).split('.').map(Number);
  if (!/^\d+\.\d{1,2}\.\d{1,2}$/.test(expect.version)) errs.push(`verze ${expect.version} není stabilní (X.Y.Z)`);
  if (String(apk.signer || '').replace(/[^0-9a-fA-F]/g, '').length !== 64) errs.push('z APK se nepodařilo přečíst otisk podpisu');
  if (apk.applicationId !== expect.applicationId) errs.push(`balíček v APK je ${apk.applicationId || '?'}, čeká se ${expect.applicationId}`);
  if (apk.versionName !== expect.version) errs.push(`verze v APK je ${apk.versionName || '?'}, čeká se ${expect.version}`);
  if (Number(apk.versionCode) !== a * 10000 + b * 100 + c) errs.push(`číslo verze v APK je ${apk.versionCode || '?'}, čeká se ${a * 10000 + b * 100 + c}`);
  if (/^v\d/.test(ref) && ref !== `v${expect.version}`) errs.push(`značka ${ref} neodpovídá verzi ${expect.version}`);
  return errs;
}

/**
 * Otisk podpisu (SHA-256) z výpisu „apksigner verify --print-certs“.
 * Starší apksigner píše „Signer #1 certificate SHA-256 digest: …“, novější u APK s více schématy podpisu
 * „Signer (minSdkVersion=24, maxSdkVersion=…) certificate SHA-256 digest: …“, tedy i víc řádků se stejným otiskem,
 * a build-tools 37 píše „V2 Signer: certificate SHA-256 digest: …“ (ověřeno na vydaném APK 1.5.0).
 * Řádky razítka zdroje (Source Stamp Signer) se nepočítají. Vrací { signer, errors }: otisk musí být právě jeden.
 */
export function signerFromCerts(text) {
  const found = new Set();
  for (const line of String(text || '').split(/\r?\n/)) {
    const m = /^(?:Signer\b(?! *Stamp)[^:]*|V\d+(?:\.\d+)? Signer:\s*)\bcertificate SHA-256 digest:\s*([0-9a-fA-F:\s]+)$/.exec(line.trim());
    if (m) found.add(m[1].replace(/[^0-9a-fA-F]/g, '').toLowerCase());
  }
  const all = [...found];
  if (!all.length) return { signer: '', errors: ['ve výpisu apksigner není žádný řádek s otiskem podpisu (SHA-256)'] };
  if (all.length > 1) return { signer: '', errors: [`APK má víc různých podpisových certifikátů (${all.length}), čeká se jeden`] };
  if (all[0].length !== 64) return { signer: '', errors: [`otisk podpisu má ${all[0].length} znaků, čeká se 64`] };
  return { signer: all[0], errors: [] };
}

// Použití: node scripts/release-notes.mjs <release|debug> <soubor s výpisem apksigner> <balíček z APK> <versionCode z APK> <versionName z APK> [značka]
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [variant = 'debug', certsFile = '', applicationId = '', versionCode = '', versionName = '', ref = ''] = process.argv.slice(2);
  let certs = '';
  try { certs = fs.readFileSync(certsFile, 'utf8'); } catch (e) { console.error(`Vydání zastaveno:\n- výpis apksigner nejde přečíst (${certsFile || 'chybí cesta'})`); process.exit(1); }
  const { signer, errors } = signerFromCerts(certs);
  if (errors.length) {
    // do logu jen tvar řádků (bez hodnot), aby šlo poznat formát, kdyby se zase změnil
    const shape = certs.split(/\r?\n/).filter((l) => /digest/i.test(l)).map((l) => l.replace(/:\s.*$/, ': …'));
    console.error(`Vydání zastaveno:\n- ${errors.join('\n- ')}\nŘádky s otiskem ve výpisu apksigner:\n${shape.join('\n') || '(žádné)'}`); process.exit(1);
  }
  const { version } = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  const expectId = JSON.parse(fs.readFileSync('capacitor.config.json', 'utf8')).appId;
  const errs = verifyApk({ signer, applicationId, versionCode, versionName }, { version, applicationId: expectId }, ref);
  if (errs.length) { console.error(`Vydání zastaveno:\n- ${errs.join('\n- ')}`); process.exit(1); }
  process.stdout.write(releaseBody({ changelog: fs.readFileSync('CHANGELOG.md', 'utf8'), version, versionCode: Number(versionCode), applicationId, variant, signer }));
}
