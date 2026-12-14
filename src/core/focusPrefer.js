// Přednostní směry pro ovladač: obrazovka si může u pár prvků říct, kam má šipka vést,
// když obecné hledání podle středů (src/core/focus.js) vybere něco jiného, než hráč čeká
// (široká karta vedle úzkých dlaždic). Obecná pravidla ani váhy se tím nemění.

/**
 * rules = [[odkud, klávesa, kam], …]; list = prvky, na které teď fokus smí (candidates()).
 * Vrátí cíl, nebo null, když pravidlo není nebo cíl není dostupný (skrytý, vypnutý, pod překryvem):
 * pak rozhodne obecné hledání.
 */
export function preferNext(rules, from, key, list) {
  for (const [a, k, b] of rules) if (a === from && k === key) return b && b !== from && list.includes(b) ? b : null;
  return null;
}
