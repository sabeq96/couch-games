import { Filter, Frequency, Gain, Noise, Oscillator } from "tone";
import type { ToneAudioNode } from "tone";

// What sound effects are made of: sweeps of a wave or of noise, made on the spot and thrown away.

interface Shape {
  /** Hertz at the start and the end. */
  from: number;
  to?: number;
  /** Seconds. */
  dur: number;
  gain?: number;
  attack?: number;
}
export interface Sweep extends Shape {
  type?: "sine" | "triangle" | "square" | "sawtooth";
}
export interface Hiss extends Shape {
  type?: "bandpass" | "highpass" | "lowpass";
  q?: number;
}

/** A wave that slides from one pitch to another and fades out. */
export function sweep(
  out: ToneAudioNode,
  t: number,
  { type = "triangle", from, to = from, dur, gain = 0.3, attack = 0.004 }: Sweep,
): void {
  const amp = new Gain(0).connect(out);
  const osc = new Oscillator({ type, frequency: from }).connect(amp);
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  fade(amp, t, dur, gain, attack);
  osc.onstop = () => {
    osc.dispose();
    amp.dispose();
  };
  osc.start(t).stop(t + dur + 0.02);
}

/** Noise through a filter that slides, for skids, puffs and splashes. */
export function hiss(
  out: ToneAudioNode,
  t: number,
  { from, to = from, dur, gain = 0.3, attack = 0.004, type = "bandpass", q = 1 }: Hiss,
): void {
  const amp = new Gain(0).connect(out);
  const filter = new Filter({ frequency: from, type, Q: q }).connect(amp);
  const noise = new Noise("white").connect(filter);
  filter.frequency.setValueAtTime(from, t);
  filter.frequency.exponentialRampToValueAtTime(to, t + dur);
  fade(amp, t, dur, gain, attack);
  noise.onstop = () => {
    noise.dispose();
    filter.dispose();
    amp.dispose();
  };
  noise.start(t).stop(t + dur + 0.02);
}

function fade(amp: Gain, t: number, dur: number, gain: number, attack: number): void {
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(gain, t + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
}

/** A note such as "C4" in hertz. */
export const hz = (note: string): number => Frequency(note).toFrequency();
/** The same wave on one note after another, `gap` seconds apart; 0 plays a chord. */
export function tune(
  out: ToneAudioNode,
  t: number,
  notes: ReadonlyArray<string>,
  gap: number,
  o: Omit<Sweep, "from" | "to">,
): void {
  notes.forEach((n, i) => sweep(out, t + i * gap, { ...o, from: hz(n) }));
}
