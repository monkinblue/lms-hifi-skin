// ============================================================================
// Silverface Hi-Fi // Zero-Asset Web Audio Mechanical Relay & Latch Acoustics
// Opt-in only (default OFF), SSR/Node-safe, synchronous iOS-Safari gesture safe.
// ============================================================================

type AudioContextCtor = typeof AudioContext;

let sharedCtx: AudioContext | null = null;
let sharedNoiseBuffer: AudioBuffer | null = null;

function resolveAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as Window & {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

/**
 * Returns whether Web Audio synthesis is available in the current runtime.
 */
export function isHiFiAudioAvailable(): boolean {
  return resolveAudioContextCtor() !== null;
}

/**
 * Lazily creates and synchronously resumes the shared AudioContext.
 * Must be safe to call synchronously inside a user pointer/click gesture (iOS Safari).
 */
export function unlockHiFiAudio(): AudioContext | null {
  const Ctor = resolveAudioContextCtor();
  if (!Ctor) return null;
  try {
    if (!sharedCtx || sharedCtx.state === 'closed') {
      sharedCtx = new Ctor();
      sharedNoiseBuffer = null;
    }
    if (sharedCtx.state === 'suspended') {
      const maybePromise = sharedCtx.resume();
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {
          // Ignore autoplay restriction rejections until a user gesture occurs
        });
      }
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

function getImpulseNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (sharedNoiseBuffer && sharedNoiseBuffer.sampleRate === ctx.sampleRate) {
    return sharedNoiseBuffer;
  }
  const length = Math.max(128, Math.floor(ctx.sampleRate * 0.04));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Deterministic pseudo-random filtered impulse (no external assets)
  let seed = 0x9e3779b9;
  for (let i = 0; i < length; i += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const white = (seed / 0xffffffff) * 2 - 1;
    const env = Math.exp(-i / (ctx.sampleRate * 0.0055));
    data[i] = white * env;
  }
  sharedNoiseBuffer = buffer;
  return buffer;
}

function scheduleRelayTransient(
  ctx: AudioContext,
  startTime: number,
  options: {
    clickGain: number;
    clickFreqHz: number;
    clickQ: number;
    thumpFreqHz?: number;
    thumpGain?: number;
    decaySec: number;
  },
): void {
  const noiseSrc = ctx.createBufferSource();
  noiseSrc.buffer = getImpulseNoiseBuffer(ctx);

  const bandpass = ctx.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.frequency.setValueAtTime(options.clickFreqHz, startTime);
  bandpass.Q.setValueAtTime(options.clickQ, startTime);

  const clickGain = ctx.createGain();
  clickGain.gain.setValueAtTime(0.0001, startTime);
  clickGain.gain.linearRampToValueAtTime(options.clickGain, startTime + 0.0012);
  clickGain.gain.exponentialRampToValueAtTime(0.0001, startTime + options.decaySec);

  noiseSrc.connect(bandpass);
  bandpass.connect(clickGain);
  clickGain.connect(ctx.destination);

  noiseSrc.start(startTime);
  noiseSrc.stop(startTime + options.decaySec + 0.01);

  if (options.thumpFreqHz && options.thumpGain) {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(options.thumpFreqHz, startTime);
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(55, options.thumpFreqHz * 0.48),
      startTime + options.decaySec,
    );

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.0001, startTime);
    oscGain.gain.linearRampToValueAtTime(options.thumpGain, startTime + 0.0015);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, startTime + options.decaySec);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + options.decaySec + 0.01);
  }
}

/**
 * Plays a vintage speaker protection relay double-clack (~56ms solenoid snap + seating).
 * Safe no-op in SSR/Node or when audio is not unlocked.
 */
export function playProtectionRelayClick(): boolean {
  const ctx = unlockHiFiAudio();
  if (!ctx) return false;
  try {
    const t0 = ctx.currentTime + 0.004;
    // Primary armature pull-in
    scheduleRelayTransient(ctx, t0, {
      clickGain: 0.24,
      clickFreqHz: 1850,
      clickQ: 2.2,
      thumpFreqHz: 210,
      thumpGain: 0.14,
      decaySec: 0.028,
    });
    // Secondary contact closure clack (~56ms later)
    scheduleRelayTransient(ctx, t0 + 0.056, {
      clickGain: 0.3,
      clickFreqHz: 2350,
      clickQ: 2.6,
      thumpFreqHz: 175,
      thumpGain: 0.17,
      decaySec: 0.034,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Plays a subtle brushed-aluminum latching pushbutton detent click.
 * Synchronous for immediate iOS Safari gesture responsiveness.
 */
export function playLatchDetentClick(): boolean {
  const ctx = unlockHiFiAudio();
  if (!ctx) return false;
  try {
    const t0 = ctx.currentTime + 0.001;
    scheduleRelayTransient(ctx, t0, {
      clickGain: 0.12,
      clickFreqHz: 2950,
      clickQ: 3.1,
      thumpFreqHz: 320,
      thumpGain: 0.045,
      decaySec: 0.014,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Test helper to reset cached AudioContext state cleanly between tests.
 */
export function resetHiFiAudioForTests(): void {
  sharedCtx = null;
  sharedNoiseBuffer = null;
}
