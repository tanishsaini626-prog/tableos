"use client";

/**
 * Zero-dependency Web Audio API operational sound synthesizer.
 * Produces crisp, pleasant restaurant chimes with no external audio files.
 */

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx) {
    sharedCtx = new AudioCtx();
  }
  return sharedCtx;
}

export function unlockAudioContext(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === "suspended") {
    void ctx.resume();
  }
}

function playTone(
  ctx: AudioContext,
  frequency: number,
  startOffset: number,
  duration: number,
  type: OscillatorType = "sine",
  peakGain = 0.16
): void {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(frequency, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/** Soft two-tone bell when a new pending_staff order arrives on Staff Floor */
export function playNewOrderChime(): void {
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== "running") return;
  playTone(ctx, 523.25, 0, 0.24, "sine", 0.14); // C5
  playTone(ctx, 659.25, 0.14, 0.34, "sine", 0.16); // E5
}

/** Crisp double pulse when a guest calls a waiter */
export function playWaiterAlert(): void {
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== "running") return;
  playTone(ctx, 880, 0, 0.14, "triangle", 0.18); // A5
  playTone(ctx, 880, 0.2, 0.18, "triangle", 0.18); // A5
}

/** Bright kitchen pass bell when a new ticket lands on a KDS station */
export function playKitchenTicketChime(): void {
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== "running") return;
  playTone(ctx, 783.99, 0, 0.16, "sine", 0.14); // G5
  playTone(ctx, 987.77, 0.11, 0.18, "sine", 0.15); // B5
  playTone(ctx, 1174.66, 0.22, 0.32, "triangle", 0.14); // D6
}
