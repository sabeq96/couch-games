import { Filter, Gain, Oscillator } from "tone";
import type { ToneAudioNode } from "tone";
import { hiss, sweep, tune } from "../sound/effects.ts";
import type { Engine, GameSound } from "../sound/types.ts";

export const kartSound: GameSound = {
  id: "kart",
  name: "Kart",
  song: {
    name: "Sunday Drivers",
    bpm: 138,
    swing: 0.12,
    look: "Bouncy pulse lead, round bass, claps",
    voices: { lead: "pulse", keys: "stab", drums: "pop" },
    sections: [
      { bars: "A", lead: true, drums: true },
      { bars: "A", lead: true, drums: true, bells: true },
      { bars: "B", lead: true, drums: true },
      { bars: "A", lead: true, drums: true, bells: true },
    ],
    A: {
      chords: [
        "G3 C4 E4/C2",
        "A3 C4 E4/A1",
        "A3 C4 F4/F2",
        "G3 B3 D4/G1",
        "G3 C4 E4/C2",
        "G#3 B3 D4/E2",
        "A3 C4 F4/F2 Ab3 C4 F4/F2",
        "G3 C4 E4/C2 G3 B3 D4/G1",
      ],
      lead: "E5 . G5 . E5 D5 C5 . | A4 . C5 . E5 - . . | F5 . A5 . F5 E5 C5 . | D5 - . G4 B4 D5 . . | E5 . G5 . C6 B5 G5 . | G#5 . E5 . B4 - . . | A5 . F5 . Ab5 . F5 . | E5 - D5 . D5 - . .",
    },
    B: {
      chords: [
        "A3 C4 F4/F2",
        "G3 B3 D4/G1",
        "G3 B3 E4/E2",
        "A3 C4 E4/A1",
        "A3 C4 F4/F2",
        "G3 B3 F4/G1",
        "G3 C4 E4/C2",
        "G3 B3 D4/G1",
      ],
      lead: "A5 - - F5 A5 . C6 . | B5 - - G5 D5 . . . | G5 - - E5 G5 . B5 . | A5 - - - E5 . . . | F5 . E5 . F5 . A5 . | G5 . F5 . G5 . B5 . | C6 - - G5 E5 . G5 . | D5 - G5 - . . . .",
    },
  },
  effects: {
    pickup: {
      name: "Item box",
      play: (o, t) =>
        tune(o, t, ["E5", "G5", "B5", "E6"], 0.045, { type: "square", dur: 0.12, gain: 0.2 }),
    },
    boost: {
      name: "Boost",
      play: (o, t) => {
        sweep(o, t, { type: "sawtooth", from: 110, to: 520, dur: 0.6, gain: 0.25, attack: 0.05 });
        hiss(o, t, { from: 500, to: 3500, dur: 0.7, gain: 0.7, attack: 0.08 });
      },
    },
    drift: {
      name: "Drift",
      play: (o, t) => {
        hiss(o, t, { from: 1500, to: 1150, dur: 0.6, gain: 1.6, attack: 0.05, q: 7 });
        hiss(o, t, { from: 500, dur: 0.5, gain: 0.35, attack: 0.05 });
      },
    },
    bump: {
      name: "Bump",
      play: (o, t) => {
        sweep(o, t, { from: 190, to: 60, dur: 0.18, gain: 0.55 });
        hiss(o, t, { from: 900, to: 300, dur: 0.1, gain: 0.35 });
      },
    },
    spin: {
      name: "Spin out",
      play: (o, t) => {
        for (let i = 0; i < 5; i++) {
          sweep(o, t + i * 0.13, { from: 700 - i * 90, to: 380 - i * 45, dur: 0.14, gain: 0.25 });
        }
      },
    },
    splash: {
      name: "Into the pool",
      play: (o, t) => {
        hiss(o, t, { type: "lowpass", from: 4000, to: 300, dur: 0.7, gain: 0.9, attack: 0.02 });
        sweep(o, t, { from: 320, to: 70, dur: 0.3, gain: 0.3 });
      },
    },
    meow: {
      name: "Cat",
      play: (o, t) => {
        sweep(o, t, { type: "triangle", from: 520, to: 880, dur: 0.18, gain: 0.25, attack: 0.04 });
        sweep(o, t + 0.16, { type: "triangle", from: 880, to: 430, dur: 0.42, gain: 0.25 });
      },
    },
    lap: {
      name: "Last lap",
      play: (o, t) =>
        tune(o, t, ["G5", "G5", "G5", "C6"], 0.11, { type: "square", dur: 0.16, gain: 0.2 }),
    },
  },
  engine: makeEngine,
};

/** The kart engine runs on and on; set(0…1) is how fast the kart goes. */
function makeEngine(out: ToneAudioNode): Engine {
  const amp = new Gain(0).connect(out);
  const filter = new Filter(300, "lowpass").connect(amp);
  const a = new Oscillator({ type: "sawtooth", frequency: 45, volume: -8 }).connect(filter).start();
  const b = new Oscillator({ type: "square", frequency: 22.5, volume: -10 })
    .connect(filter)
    .start();
  const set = (speed: number) => {
    a.frequency.rampTo(45 + speed * 95, 0.12);
    b.frequency.rampTo(22.5 + speed * 47.5, 0.12);
    filter.frequency.rampTo(260 + speed * 700, 0.12);
    amp.gain.rampTo(0.16 + speed * 0.1, 0.12);
  };
  set(0);
  return {
    set,
    stop: () => {
      amp.gain.rampTo(0, 0.1);
      setTimeout(() => [a, b, filter, amp].forEach((n) => n.dispose()), 250);
    },
  };
}
