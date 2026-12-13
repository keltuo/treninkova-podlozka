import { describe, it, expect, beforeEach, vi } from 'vitest';

// Hudba při odchodu aplikace na pozadí: přeruší se a pokračuje od stejného místa, až když o to přehrávač požádá.
let made;
class FakeAudio {
  constructor(src) { this.src = src; this.paused = true; this.plays = 0; made.push(this); }
  play() { this.paused = false; this.plays++; return Promise.resolve(); }
  pause() { this.paused = true; }
  addEventListener() {}
  load() {}
}

describe('hudba a pozadí', () => {
  let audio;
  beforeEach(async () => {
    made = [];
    vi.resetModules();
    vi.stubGlobal('Audio', FakeAudio);
    vi.stubGlobal('window', {}); // modul se při načtení ptá na hlasovou syntézu prohlížeče
    audio = await import('../src/core/audio.js');
  });
  const music = () => made.find((a) => a.src.includes('music/'));

  it('pauseMusic hudbu přeruší a resumeMusic ji pustí dál ve stejném přehrávači', () => {
    audio.playMusic('bg_main');
    const m = music();
    audio.pauseMusic();
    expect(m.paused).toBe(true);
    audio.resumeMusic();
    expect(m.paused).toBe(false);
    expect(made.filter((a) => a.src.includes('music/')).length).toBe(1); // nezačíná znovu od začátku
  });

  it('resumeMusic hrající hudbu nespouští podruhé', () => {
    audio.playMusic('bg_main');
    audio.resumeMusic();
    expect(music().plays).toBe(1);
  });

  it('po skončení tréninku (stopMusic) už resumeMusic nic nepustí', () => {
    audio.playMusic('bg_main');
    const m = music();
    audio.stopMusic();
    audio.resumeMusic();
    expect(m.paused).toBe(true);
  });

  it('bez hudby pauseMusic ani resumeMusic nespadnou', () => {
    expect(() => { audio.pauseMusic(); audio.resumeMusic(); }).not.toThrow();
  });
});

describe('zvukové efekty', () => {
  const sfxMade = () => made.filter((a) => a.src.includes('sfx/')).map((a) => a.src.split('/').pop());
  const load = async (AudioClass) => { made = []; vi.resetModules(); vi.stubGlobal('window', {}); vi.stubGlobal('Audio', AudioClass); return import('../src/core/audio.js'); };
  const settle = () => new Promise((r) => setTimeout(r, 10));

  it('zablokované přehrání nehledá MP3, které neexistuje', async () => {
    class Blocked extends FakeAudio { play() { return Promise.reject(new Error('NotAllowedError')); } }
    const audio = await load(Blocked);
    audio.sfx('intro'); await settle();
    expect(sfxMade()).toEqual(['intro.wav']);
  });

  it('když WAV opravdu chybí, zkusí se MP3', async () => {
    class Missing extends FakeAudio { play() { setTimeout(() => this.onerror && this.onerror(), 0); return new Promise(() => {}); } }
    const audio = await load(Missing);
    audio.sfx('intro'); await settle();
    expect(sfxMade()).toEqual(['intro.wav', 'intro.mp3']);
  });
});

describe('kontejner aplikace', () => {
  it('nejde posunout ani programově (overflow: clip), jinak po otočení telefonu zůstane obrazovka uříznutá', async () => {
    const css = (await import('node:fs')).readFileSync('src/ui/styles.css', 'utf8');
    const rule = /#app\s*\{([^}]*)\}/.exec(css)[1];
    expect(rule).toMatch(/overflow:\s*hidden;\s*overflow:\s*clip/);
  });
});
