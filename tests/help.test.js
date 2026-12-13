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

describe('Obrázkový průvodce', () => {
  it('každé téma má návod, vlastní název a lokální snímek WebP', () => {
    const sections = helpSections();
    expect(new Set(sections.map(([label]) => label)).size).toBe(sections.length);
    for (const [, steps, file, symbol, heading] of sections) {
      expect(steps).toHaveLength(3);
      expect(heading).toBeTruthy();
      expect(symbol).toBeTruthy();
      const image = fs.readFileSync(`assets/img/art/guide/${file}.webp`);
      expect(image.toString('ascii', 8, 12)).toBe('WEBP');
    }
  });

  it('vysvětluje cestu do historie a anonymní export reportu', () => {
    const topics = new Map(helpSections());
    expect(topics.get('Můj pokrok').join(' ')).toContain('Tento týden');
    expect(topics.get('Report trenérovi').join(' ')).toContain('Bez jména');
  });
});
