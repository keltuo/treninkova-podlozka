import { describe, it, expect, vi, beforeEach } from 'vitest';

// televize: zvuk a barvy se v testu jen zaznamenávají
vi.mock('../src/core/audio.js', () => ({ setVolume: vi.fn(), setVoiceMode: vi.fn(), setVoiceStyle: vi.fn(), stopVoice: vi.fn(), stopMusic: vi.fn() }));
vi.mock('../src/ui/theme.js', () => ({ applyTheme: vi.fn(), getTeam: vi.fn(() => null) }));

import { buildStart, readStart, decode, stateMsg, finishedMsg, NAMESPACE } from '../src/cast/protocol.js';
import { createReceiver } from '../src/cast/receiver.js';
import { allDrills } from '../src/domain/trainer.js';
import { getMat } from '../src/config/mats.js';
import { setVolume } from '../src/core/audio.js';

const mat = getMat('uniteam-90x60');
const workout = allDrills().slice(0, 3);
const profile = { id: 'p1', name: 'Kuba', avatar: 2, color: '#FF0000', color2: '#FFFFFF', jersey: '7', team: null, hand: 'left', face: 0, xp: 420, level: 3, photo: 'data:image/png;base64,' + 'A'.repeat(90000), aliases: ['x'] };
const start = () => buildStart({ profile, workout, mat, tempoMul: 0.8 }, { volVoice: 0.5, volMusic: 0, voiceMode: 'beeps', pin: '1234', matId: 'x' });

describe('zprávy castování', () => {
  it('jmenný prostor má tvar, který Google Cast vyžaduje', () => {
    expect(NAMESPACE.startsWith('urn:x-cast:')).toBe(true);
  });

  it('start nese jen to, co televize potřebuje: žádný postup, fotku ani PIN', () => {
    const m = start();
    expect(m.profile).toEqual({ id: 'p1', name: 'Kuba', avatar: 2, color: '#FF0000', color2: '#FFFFFF', jersey: '7', hand: 'left', face: 0 });
    expect(m.audio).toEqual({ volVoice: 0.5, volMusic: 0, voiceMode: 'beeps' });
    expect(m.drills).toEqual(workout.map((d) => d.id));
    expect(JSON.stringify(m)).not.toMatch(/1234|base64|xp/);
  });

  it('zpráva se vejde do limitu Google Cast (64 kB) i pro nejdelší trénink', () => {
    const m = buildStart({ profile, workout: allDrills(), mat, tempoMul: 1 }, {});
    expect(JSON.stringify(m).length).toBeLessThan(64 * 1024);
  });

  it('televize ze zprávy složí stejný trénink', () => {
    const p = readStart(JSON.parse(JSON.stringify(start())));
    expect(p.workout.map((d) => d.id)).toEqual(workout.map((d) => d.id));
    expect(p.mat.id).toBe(mat.id);
    expect(p.tempoMul).toBe(0.8);
    expect(p.profile.hand).toBe('left');
    expect(p.audio.volMusic).toBe(0);
  });

  it('neznámé cviky se vynechají a nesmyslná zpráva se odmítne', () => {
    const m = start();
    expect(readStart({ ...m, drills: ['nic-takoveho', workout[1].id] }).workout.map((d) => d.id)).toEqual([workout[1].id]);
    expect(readStart({ ...m, drills: ['nic-takoveho'] })).toBeNull();
    expect(readStart({ ...m, drills: 'x' })).toBeNull();
    expect(readStart({ ...m, profile: null })).toBeNull();
    expect(readStart({ type: 'pause' })).toBeNull();
    expect(readStart(null)).toBeNull();
  });

  it('nesmyslné tempo se nahradí běžným a neznámá podložka výchozí', () => {
    const m = start();
    expect(readStart({ ...m, tempoMul: 'rychle' }).tempoMul).toBe(1);
    expect(readStart({ ...m, tempoMul: 50 }).tempoMul).toBe(1);
    expect(readStart({ ...m, matId: 'neexistuje' }).mat.id).toBe('uniteam-90x60');
  });

  it('decode přijme text i objekt a odmítne ostatní', () => {
    expect(decode('{"type":"pause"}')).toEqual({ type: 'pause' });
    expect(decode({ type: 'stop' })).toEqual({ type: 'stop' });
    expect(decode('{rozbité')).toBeNull();
    expect(decode('"text"')).toBeNull();
    expect(decode({ bez: 'typu' })).toBeNull();
    expect(decode(null)).toBeNull();
  });
});

describe('televize při castování', () => {
  let link; let go; let handler; let senders; let controls; let tv;
  const lastGo = () => go.mock.calls.at(-1);
  const play = () => { handler(start()); const cast = lastGo()[1].cast; cast.bind(controls); return cast; };

  beforeEach(() => {
    vi.clearAllMocks();
    link = { send: vi.fn(), stop: vi.fn(), onMessage: (fn) => { handler = fn; }, onSenders: (fn) => { senders = fn; } };
    go = vi.fn();
    controls = { pause: vi.fn(), resume: vi.fn(), slow: vi.fn(), stop: vi.fn(), dispose: vi.fn() };
    tv = createReceiver(go, link);
  });

  it('start spustí přehrávač s tréninkem z tabletu a nastaví zvuk', () => {
    handler(start());
    const [name, params] = lastGo();
    expect(name).toBe('player');
    expect(params.workout.map((d) => d.id)).toEqual(workout.map((d) => d.id));
    expect(params.tempoMul).toBe(0.8);
    expect(setVolume).toHaveBeenCalledWith('voice', 0.5);
    expect(setVolume).toHaveBeenCalledWith('music', 0);
  });

  it('povely z tabletu se předají běžícímu tréninku', () => {
    play();
    handler({ type: 'pause' }); handler({ type: 'resume' }); handler({ type: 'slow' }); handler({ type: 'stop' });
    expect([controls.pause, controls.resume, controls.slow, controls.stop].map((f) => f.mock.calls.length)).toEqual([1, 1, 1, 1]);
  });

  it('povely mimo trénink se zahodí', () => {
    expect(() => { handler({ type: 'pause' }); handler({ type: 'stop' }); tv.handle({ type: 'nesmysl' }); }).not.toThrow();
    expect(go).not.toHaveBeenCalled();
  });

  it('průběh a výsledek se hlásí tabletu, po konci se televize vrátí do klidu', () => {
    const cast = play();
    cast.onState({ idx: 1, total: 3, name: 'Cvik', phase: 'play', paused: false, done: 1 });
    expect(link.send).toHaveBeenLastCalledWith(stateMsg({ idx: 1, total: 3, name: 'Cvik', phase: 'play', paused: false, done: 1 }));
    cast.onFinish({ done: 3, aborted: false });
    expect(link.send).toHaveBeenLastCalledWith(finishedMsg(3, false));
    expect(lastGo()[0]).toBe('castIdle');
    handler({ type: 'pause' }); // trénink už neběží
    expect(controls.pause).not.toHaveBeenCalled();
  });

  it('nový start uprostřed tréninku ten starý ukončí bez hlášení výsledku', () => {
    play();
    handler(start());
    expect(controls.dispose).toHaveBeenCalledTimes(1);
    expect(link.send).not.toHaveBeenCalled();
    expect(lastGo()[0]).toBe('player');
  });

  it('reset zahodí běžící trénink a ukáže úvodní obrazovku', () => {
    play();
    handler({ type: 'reset' });
    expect(controls.dispose).toHaveBeenCalledTimes(1);
    expect(lastGo()[0]).toBe('castIdle');
  });

  it('když se tablet odpojí mimo trénink, televize se uvolní hned', () => {
    senders(0);
    expect(link.stop).toHaveBeenCalledTimes(1);
  });

  it('když se tablet odpojí během tréninku, cvičení doběhne a televize se uvolní až potom', () => {
    const cast = play();
    senders(0);
    expect(link.stop).not.toHaveBeenCalled();
    cast.onFinish({ done: 3, aborted: false });
    expect(link.stop).toHaveBeenCalledTimes(1);
  });

  it('když se tablet během tréninku znovu připojí, televize běží dál', () => {
    const cast = play();
    senders(0); senders(1);
    cast.onFinish({ done: 2, aborted: true });
    expect(link.stop).not.toHaveBeenCalled();
  });
});
