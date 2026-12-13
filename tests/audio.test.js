import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

afterEach(() => { vi.useRealTimers(); });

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

describe('povely zón v rychlém tempu', () => {
  // délky skutečných nahrávek v MP3 (s)
  const DUR = { zone_1: 0.744, zone_2: 0.6, zone_3: 0.648, zone_4: 0.744, zone_5: 0.648, zone_6: 0.768 };
  let audio; let played;
  class Clip extends FakeAudio {
    constructor(src) { super(src); const k = src.split('/').pop().replace('.mp3', ''); this.duration = DUR[k] || 2; this.key = k; this.timer = null; }
    play() { this.paused = false; played.push(this.key); clearTimeout(this.timer); this.timer = setTimeout(() => { this.paused = true; if (this.onended) this.onended(); }, this.duration * 1000); return Promise.resolve(); }
    pause() { this.paused = true; clearTimeout(this.timer); }
  }
  beforeEach(async () => {
    vi.useFakeTimers();
    made = []; played = [];
    vi.resetModules(); vi.stubGlobal('window', {}); vi.stubGlobal('Audio', Clip);
    audio = await import('../src/core/audio.js');
  });
  const run = (keys, stepMs, opts) => { for (const k of keys) { audio.say(k, opts); vi.advanceTimersByTime(stepMs); } };
  const zones = () => played.filter((k) => k.startsWith('zone_'));

  it('75 BPM × 1,15 (krok 696 ms): zazní každé číslo, i když nahrávka trvá 744 ms', () => {
    run(['zone_1', 'zone_5', 'zone_1', 'zone_5'], 696);
    expect(zones()).toEqual(['zone_1', 'zone_5', 'zone_1', 'zone_5']);
  });

  it('krok 632 ms: zazní celá řada 2 až 6', () => {
    run(['zone_2', 'zone_3', 'zone_4', 'zone_5', 'zone_6'], 632);
    expect(zones()).toEqual(['zone_2', 'zone_3', 'zone_4', 'zone_5', 'zone_6']);
  });

  it('pomalé tempo se nezměnilo: čísla se neusekávají a zazní všechna', () => {
    run(['zone_1', 'zone_5', 'zone_1'], 1000);
    expect(zones()).toEqual(['zone_1', 'zone_5', 'zone_1']);
    expect(made.every((a) => a.paused)).toBe(true);
  });

  it('číslo, které je teprve v půlce, se nechá doříct a další se přeskočí', () => {
    run(['zone_1', 'zone_5', 'zone_1', 'zone_5'], 350);
    expect(zones()).toEqual(['zone_1', 'zone_1']);
  });

  it('usekává se jen povel: věta Trenéra se kvůli číslu nepřeruší', () => {
    audio.say('task_neco', { kind: 'phrase' }); // 2 s
    vi.advanceTimersByTime(1800);
    audio.say('zone_1');
    expect(zones()).toEqual([]);
    expect(made.find((a) => a.key === 'task_neco').paused).toBe(false);
  });

  it('odpočet čekající ve frontě má přednost před dalším číslem', () => {
    audio.say('zone_1');
    vi.advanceTimersByTime(600);
    audio.say('countdown_3', { kind: 'urgent' });
    audio.say('zone_5'); // nesmí useknout jedničku a předběhnout odpočet
    vi.advanceTimersByTime(400);
    expect(played).toEqual(['zone_1', 'countdown_3']);
  });
});
