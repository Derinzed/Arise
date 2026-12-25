type DungeonSoundType =
  | 'step'
  | 'hit'
  | 'crit'
  | 'hurt'
  | 'gold'
  | 'potion'
  | 'guard'
  | 'victory'
  | 'defeat'
  | 'shop';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume();
  }
  return sharedAudioCtx;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  durationSec: number,
  type: OscillatorType,
  gainPeak: number,
  delaySec = 0,
  endFreq?: number
) {
  const start = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), start + durationSec);
  }
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + durationSec + 0.02);
}

export function playDungeonSound(sound: DungeonSoundType, muted: boolean): void {
  if (muted) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    switch (sound) {
      case 'step':
        playTone(ctx, 160, 0.045, 'triangle', 0.035, 0, 110);
        break;
      case 'hit':
        playTone(ctx, 260, 0.09, 'sawtooth', 0.06, 0, 95);
        break;
      case 'crit':
        playTone(ctx, 520, 0.12, 'sawtooth', 0.08, 0, 180);
        playTone(ctx, 880, 0.14, 'triangle', 0.06, 0.04, 620);
        break;
      case 'hurt':
        playTone(ctx, 135, 0.14, 'square', 0.065, 0, 68);
        break;
      case 'gold':
        playTone(ctx, 740, 0.09, 'sine', 0.06, 0);
        playTone(ctx, 1046, 0.14, 'sine', 0.06, 0.06);
        break;
      case 'potion':
        playTone(ctx, 420, 0.14, 'sine', 0.06, 0, 720);
        playTone(ctx, 640, 0.16, 'sine', 0.05, 0.08, 920);
        break;
      case 'guard':
        playTone(ctx, 310, 0.11, 'triangle', 0.06, 0, 220);
        break;
      case 'shop':
        playTone(ctx, 660, 0.08, 'triangle', 0.06, 0);
        playTone(ctx, 880, 0.12, 'triangle', 0.06, 0.06);
        break;
      case 'victory':
        playTone(ctx, 523.25, 0.14, 'triangle', 0.07, 0);
        playTone(ctx, 659.25, 0.14, 'triangle', 0.07, 0.1);
        playTone(ctx, 783.99, 0.16, 'triangle', 0.07, 0.2);
        playTone(ctx, 1046.5, 0.28, 'sine', 0.08, 0.32);
        break;
      case 'defeat':
        playTone(ctx, 293.66, 0.18, 'sawtooth', 0.06, 0, 240);
        playTone(ctx, 220, 0.22, 'sawtooth', 0.06, 0.16, 165);
        playTone(ctx, 146.83, 0.32, 'triangle', 0.07, 0.34, 98);
        break;
    }
  } catch {
    // Audio playback is optional; ignore browser autoplay restrictions
  }
}
