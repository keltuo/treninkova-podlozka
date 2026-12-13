import { describe, it, expect } from 'vitest';
import fs from 'node:fs';

// Vývojová pomůcka src/dev/shots.js maže všechna data. Do sestavené aplikace se nesmí dostat.
describe('vývojové pomůcky', () => {
  const main = fs.readFileSync('src/main.js', 'utf8');

  it('shots.js se načítá jen uvnitř podmínky import.meta.env.DEV', () => {
    const at = main.indexOf("import('./dev/shots.js')");
    expect(at).toBeGreaterThan(-1);
    const guard = main.lastIndexOf('if (import.meta.env.DEV) {', at);
    expect(guard).toBeGreaterThan(-1);
    // mezi podmínkou a importem se blok nesmí zavřít
    const between = main.slice(guard + 'if (import.meta.env.DEV) {'.length, at);
    const depth = [...between].reduce((d, ch) => (ch === '{' ? d + 1 : ch === '}' ? d - 1 : d), 0);
    expect(depth).toBeGreaterThanOrEqual(0);
    expect(between.split('\n').some((l) => /^\s*}\s*$/.test(l) && l.startsWith('  }'))).toBe(false);
  });

  it('nikde jinde se shots.js nenačítá', () => {
    const files = fs.readdirSync('src', { recursive: true }).filter((f) => String(f).endsWith('.js') && !String(f).includes('dev'));
    const users = files.filter((f) => fs.readFileSync(`src/${f}`, 'utf8').includes('dev/shots'));
    expect(users.map(String)).toEqual(['main.js']);
  });

  it('ukázkový hráč (?demo) nic nemaže', () => {
    expect(fs.readFileSync('src/dev/demo.js', 'utf8')).not.toMatch(/\.clear\(|\.remove\(/);
  });
});
