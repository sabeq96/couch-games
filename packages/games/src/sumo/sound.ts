import { hiss, sweep } from "../sound/effects.ts";
import type { GameSound } from "../sound/types.ts";

export const sumoSound: GameSound = {
  id: "sumo",
  name: "Sumo",
  song: {
    name: "Paper Lanterns",
    bpm: 94,
    swing: 0,
    look: "Plucked strings, bamboo flute, big drums",
    voices: { lead: "bamboo", keys: "koto", drums: "taiko" },
    sections: [
      { bars: "A", lead: false, drums: true },
      { bars: "A", lead: true, drums: true },
      { bars: "B", lead: true, drums: true },
      { bars: "A", lead: true, drums: true, bells: true },
    ],
    A: {
      chords: [
        "A3 C4 E4/A1",
        "A3 C4 E4/A1",
        "F3 A3 C4/F2",
        "E3 B3 E4/E2",
        "A3 C4 E4/A1",
        "G3 C4 E4/C2",
        "F3 A3 C4/F2",
        "E3 B3 E4/E2",
      ],
      lead: "A4 - - B4 C5 - E5 - | . . E5 F5 E5 - C5 - | C5 - - B4 A4 - F4 - | E4 - - - - - . . | A4 - - B4 C5 - E5 - | G5 - - E5 C5 - . . | F5 - E5 C5 - B4 A4 - | B4 - - - E4 - . .",
    },
    B: {
      chords: [
        "F3 A3 C4/F2",
        "A3 C4 E4/A1",
        "F3 A3 C4/F2",
        "E3 B3 E4/E2",
        "A3 C4 E4/A1",
        "G3 C4 E4/C2",
        "F3 A3 C4/F2",
        "E3 B3 E4/E2",
      ],
      lead: "F5 - - - F5 E5 C5 - | E5 - - - - - . . | A5 - - - F5 E5 C5 - | B4 - - - - - . . | C5 - B4 A4 - - E4 - | G4 - C5 - E5 - - - | F5 E5 C5 B4 C5 - A4 - | B4 - - - - - . .",
    },
  },
  effects: {
    roll: {
      name: "Roll charge",
      play: (o, t) => {
        for (let i = 0; i < 9; i++) {
          sweep(o, t + 0.5 * (1 - (1 - i / 9) ** 1.6) + i * 0.02, {
            from: 85 + i * 9,
            to: 50 + i * 5,
            dur: 0.1,
            gain: 0.3 + i * 0.03,
          });
        }
      },
    },
    slap: {
      name: "Slap",
      play: (o, t) => {
        hiss(o, t, { from: 3200, to: 900, dur: 0.1, gain: 0.6 });
        sweep(o, t, { from: 240, to: 90, dur: 0.1, gain: 0.4 });
      },
    },
    splat: {
      name: "Splat",
      play: (o, t) => {
        hiss(o, t, { from: 1800, to: 200, dur: 0.16, gain: 0.6 });
        sweep(o, t, { from: 320, to: 70, dur: 0.18, gain: 0.35 });
      },
    },
    hit: {
      name: "Belly hit",
      play: (o, t) => {
        sweep(o, t, { from: 150, to: 42, dur: 0.38, gain: 0.8 });
        hiss(o, t, { from: 1200, to: 250, dur: 0.12, gain: 0.45 });
      },
    },
    boing: {
      name: "Mushroom bounce",
      play: (o, t) => {
        sweep(o, t, { from: 140, to: 420, dur: 0.16, gain: 0.4 });
        sweep(o, t + 0.14, { from: 400, to: 210, dur: 0.28, gain: 0.28 });
      },
    },
    fall: {
      name: "Off the pizza",
      play: (o, t) => {
        sweep(o, t, { from: 880, to: 160, dur: 0.75, gain: 0.25, attack: 0.02 });
        hiss(o, t + 0.75, { from: 700, to: 220, dur: 0.45, gain: 0.5 });
        sweep(o, t + 0.75, { from: 110, to: 40, dur: 0.3, gain: 0.6 });
      },
    },
    lid: {
      name: "Pot lid",
      play: (o, t) =>
        [
          [310, 0.3, 1.4],
          [523, 0.2, 1.1],
          [838, 0.16, 0.9],
          [1310, 0.09, 0.6],
          [1975, 0.05, 0.4],
        ].forEach(([f, gain, dur]) =>
          sweep(o, t, { type: "sine", from: f * 1.01, to: f, dur, gain, attack: 0.01 }),
        ),
    },
  },
};
