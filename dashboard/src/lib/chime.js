import { create } from 'zustand';

const KEY = 'counterflow.chimeMuted';

function readMuted() {
  try {
    return globalThis.localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export const useChime = create(() => ({ muted: readMuted() }));

let ctx = null;

export function playChime() {
  if (useChime.getState().muted) return;
  try {
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtx) return;
    ctx = ctx ?? new AudioCtx();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const start = ctx.currentTime;
    [
      [880, 0],
      [1175, 0.16],
    ].forEach(([freq, delay]) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, start + delay);
      gain.gain.exponentialRampToValueAtTime(0.25, start + delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + delay + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start + delay);
      osc.stop(start + delay + 0.32);
    });
  } catch {
    /* sound is a nice-to-have; never break the board because of it */
  }
}

// Called from a click, so unmuting also plays a preview (and satisfies the browser's
// "sound needs a user gesture" rule).
export function setMuted(muted) {
  try {
    globalThis.localStorage.setItem(KEY, muted ? '1' : '0');
  } catch {
    /* private mode: the choice just will not persist */
  }
  useChime.setState({ muted });
  if (!muted) playChime();
}