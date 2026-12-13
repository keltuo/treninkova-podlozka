import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { allDrills } from '../src/domain/trainer.js';
import links from '../src/config/links.json';

// help.js sahá na DOM jen uvnitř funkcí, takže texty jdou otestovat bez prohlížeče
const { helpSections, TV_STEPS, OTHER_DEVICES } = await import('../src/screens/help.js');

describe('nápověda Jak to funguje', () => {
  it('má oddíly s neprázdnými texty', () => {
    const s = helpSections();
    expect(s.length).toBeGreaterThanOrEqual(4);
    s.forEach(([title, items]) => { expect(title).toBeTruthy(); expect(items.length).toBeGreaterThan(0); items.forEach((t) => expect(t.length).toBeGreaterThan(20)); });
    expect(TV_STEPS.length).toBeGreaterThanOrEqual(3);
    expect(OTHER_DEVICES.length).toBe(3);
  });

  it('počet cviků bere z obsahu aplikace', () => {
    expect(JSON.stringify(helpSections())).toContain(`${allDrills().length} cviků`);
  });

  it('adresa APK je https odkaz na soubor .apk', () => {
    expect(links.apk).toMatch(/^https:\/\/github\.com\/[^/]+\/[^/]+\/releases\/latest\/download\/[\w.-]+\.apk$/);
  });

  it('je zaregistrovaná a vede na ni tlačítko z výběru hráče', () => {
    expect(fs.readFileSync('src/main.js', 'utf8')).toContain("register('help', help)");
    expect(fs.readFileSync('src/screens/profiles.js', 'utf8')).toContain("go('help')");
  });
});
