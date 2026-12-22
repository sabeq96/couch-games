import { hiss, hz, sweep, tune } from "../sound/effects.ts";
import type { GameSound } from "../sound/types.ts";

export const volleySound: GameSound = {
  id: "volley",
  name: "Beach Volley",
  song: {
    name: "Low Tide",
    bpm: 112,
    swing: 0.22,
    look: "Reedy lead, off-beat chords, a lazy summer bounce",
    voices: { lead: "bamboo", keys: "stab", drums: "pop" },
    sections: [
      { bars: "A", lead: false, drums: true },
      { bars: "A", lead: true, drums: true },
      { bars: "B", lead: true, drums: true },
      { bars: "A", lead: true, drums: true, bells: true },
    ],
    A: {
      chords: [
        "G3 B3 D4/G1",
        "G3 C4 E4/C2",
        "G3 B3 D4/G1",
        "F#3 A3 D4/D2",
        "G3 B3 E4/E2",
        "G3 C4 E4/C2",
        "A3 C4 E4/A1",
        "F#3 A3 D4/D2",
      ],
      lead: "B4 . D5 - . E5 D5 - | E5 . G5 - E5 - . . | D5 . B4 - . D5 G5 - | F#5 - E5 - D5 - . . | G5 . G5 F#5 E5 - B4 - | C5 . E5 - G5 - E5 - | A5 - G5 E5 . C5 E5 - | D5 - - - . . . .",
    },
    B: {
      chords: [
        "G3 C4 E4/C2",
        "F#3 A3 D4/D2",
        "F#3 B3 D4/B1",
        "G3 B3 E4/E2",
        "G3 C4 E4/C2",
        "F#3 A3 D4/D2",
        "G3 B3 D4/G1",
        "F#3 A3 C4 D4/D2",
      ],
      lead: "E5 - - G5 - E5 C5 - | F#5 - - A5 - F#5 D5 - | D5 . F#5 . B5 - A5 - | G5 - - - E5 - . . | C5 . E5 . G5 . C6 - | A5 - F#5 - D5 - A4 - | B4 - D5 G5 - D5 B5 - | A5 - - - . . . .",
    },
  },
  effects: {
    serve: {
      name: "Serve",
      play: (o, t) => {
        hiss(o, t, { from: 600, to: 2400, dur: 0.14, gain: 0.3, attack: 0.05 });
        sweep(o, t + 0.1, { from: 300, to: 120, dur: 0.12, gain: 0.55 });
      },
    },
    bump: {
      name: "Bump",
      play: (o, t, notes) => {
        sweep(o, t, { type: "sine", from: hz(notes[0]) * 2, dur: 0.14, gain: 0.45 });
        hiss(o, t, { from: 900, to: 400, dur: 0.05, gain: 0.25 });
      },
    },
    spike: {
      name: "Spike",
      play: (o, t) => {
        hiss(o, t, { from: 3800, to: 800, dur: 0.11, gain: 0.7 });
        sweep(o, t, { type: "sawtooth", from: 420, to: 80, dur: 0.22, gain: 0.2 });
      },
    },
    block: {
      name: "Block",
      play: (o, t) => {
        sweep(o, t, { type: "square", from: 170, to: 110, dur: 0.08, gain: 0.25 });
        sweep(o, t + 0.07, { type: "square", from: 130, to: 75, dur: 0.14, gain: 0.3 });
        hiss(o, t, { from: 1100, to: 600, dur: 0.06, gain: 0.3 });
      },
    },
    super: {
      name: "Super spike",
      play: (o, t, notes) => {
        tune(o, t, notes.slice(0, 3), 0.05, { type: "square", dur: 0.14, gain: 0.14 });
        hiss(o, t + 0.15, { from: 5000, to: 200, dur: 0.5, gain: 0.7 });
        sweep(o, t + 0.15, { from: 160, to: 38, dur: 0.5, gain: 0.8 });
      },
    },
    sand: {
      name: "Sand",
      play: (o, t) => {
        hiss(o, t, { type: "lowpass", from: 2200, to: 250, dur: 0.3, gain: 0.55, attack: 0.012 });
        sweep(o, t, { type: "sine", from: 120, to: 55, dur: 0.12, gain: 0.3 });
      },
    },
    point: {
      name: "Point",
      play: (o, t, notes) => {
        const up = notes.slice(0, 3).map((n) => hz(n) * 2);
        [...up, up[0] * 2].forEach((from, i) =>
          sweep(o, t + i * 0.09, { from, dur: i === 3 ? 0.6 : 0.2, gain: 0.22 }),
        );
      },
    },
  },
};
