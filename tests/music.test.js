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
