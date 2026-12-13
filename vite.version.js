// Verze aplikace pro build: číslo z package.json (jediný zdroj pravdy, čte ho i android/app/build.gradle),
// datum sestavení a zkrácený commit. V aplikaci je vidět v Rodiče → O aplikaci (src/core/version.js).
import fs from 'node:fs';
import { execSync } from 'node:child_process';

const git = (cmd) => { try { return execSync(`git ${cmd}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch (e) { return ''; } };

export function versionDefine() {
  const { version } = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
  let commit = git('rev-parse --short HEAD');
  if (commit && git('status --porcelain')) commit += '+'; // sestaveno s neuloženými změnami
  return {
    __APP_VERSION__: JSON.stringify(version),
    __APP_COMMIT__: JSON.stringify(commit),
    __APP_BUILT__: JSON.stringify(new Date().toISOString().slice(0, 10)),
  };
}
