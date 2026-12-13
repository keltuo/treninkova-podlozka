// Uložení a načtení souborů (záloha dat, obrázek reportu). Na webu stažení a výběr souboru,
// v Android aplikaci se soubor zapíše do dočasné složky a nabídne ke sdílení (Disk, e-mail, Soubory…).
import { Capacitor } from '@capacitor/core';

/** Uloží text jako soubor. Vrací 'saved' (web: staženo), 'shared' (Android: předáno ke sdílení). */
export async function saveTextFile(name, text) {
  if (Capacitor.isNativePlatform()) {
    const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
    const { Share } = await import('@capacitor/share');
    const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ title: name, files: [uri] });
    return 'shared';
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.style.display = 'none';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return 'saved';
}

/** Nechá uživatele vybrat soubor a vrátí jeho text; null, když výběr zruší. */
export function pickTextFile(accept = '.json,application/json') {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = accept; input.style.display = 'none';
    let done = false;
    const finish = (fn, v) => { if (done) return; done = true; input.remove(); fn(v); };
    input.addEventListener('change', () => {
      const f = input.files && input.files[0];
      if (!f) return finish(resolve, null);
      const r = new FileReader();
      r.onload = () => finish(resolve, String(r.result));
      r.onerror = () => finish(reject, new Error('Soubor se nepodařilo přečíst.'));
      r.readAsText(f);
    });
    input.addEventListener('cancel', () => finish(resolve, null));
    document.body.appendChild(input);
    input.click();
  });
}

/**
 * Uloží plátno jako obrázek PNG. Vrací 'saved' (web: staženo), 'shared' (Android: předáno ke sdílení)
 * nebo 'cancelled' (Android: uživatel sdílení zavřel).
 */
export async function saveCanvasPng(name, canvas) {
  if (Capacitor.isNativePlatform()) {
    const { Filesystem, Directory } = await import('@capacitor/filesystem');
    const { Share } = await import('@capacitor/share');
    const data = canvas.toDataURL('image/png').split(',')[1]; // bez udání kódování se data berou jako base64
    const { uri } = await Filesystem.writeFile({ path: name, data, directory: Directory.Cache });
    try { await Share.share({ title: name, files: [uri] }); } catch (e) {
      if (/cancel/i.test((e && e.message) || '')) return 'cancelled';
      throw e;
    }
    return 'shared';
  }
  const blob = await new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Obrázek se nepodařilo vytvořit.'))), 'image/png'));
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.style.display = 'none';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return 'saved';
}
