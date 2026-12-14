import phrases from '../content/phrases.json';
import { stepAt } from './footwork.js';

const byText = new Map(Object.entries(phrases.fixed)
  .filter(([id]) => id.startsWith('fw_')).map(([id, line]) => [line, id]));

export function instructionKey(drill, fw, serial) {
  if (!fw) return 'task_' + drill.id;
  return serial < 0 ? null : byText.get(fw.steps[serial % fw.steps.length].text);
}

// Pohyb může doběhnout, ale pokyn na obrazovce zůstane až do konce věty.
// Zahoď čas čekání, aby po skončení řeči nepřeskočil další krok.
export function advancePreview(t, dt, fw, beat, passMs, busy) {
  if (!busy || !fw) return t + dt;
  const local = t % passMs;
  const end = Math.min(passMs, stepAt(fw, local, beat).end);
  return local + dt >= end - 0.01 ? t : t + dt;
}
