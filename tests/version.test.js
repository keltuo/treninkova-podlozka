import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { APP_VERSION, versionLabel } from '../src/core/version.js';

describe('verze aplikace', () => {
  it('odpovídá package.json', () => {
    expect(APP_VERSION).toBe(JSON.parse(fs.readFileSync('package.json', 'utf8')).version);
  });

  it('má tvar hlavní.vedlejší.oprava, ze kterého Android počítá versionCode', () => {
    expect(APP_VERSION).toMatch(/^\d+\.\d{1,2}\.\d{1,2}$/);
  });

  it('popisek pro O aplikaci', () => {
    expect(versionLabel('1.1.0', '2026-12-03', '049f6b2')).toBe('Verze 1.1.0 · sestaveno 3. 12. 2026 · 049f6b2');
    expect(versionLabel('1.1.0', '', '')).toBe('Verze 1.1.0');
    expect(versionLabel('', '', '')).toBe('Verze neznámá');
  });
});
