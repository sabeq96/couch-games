import { hiss, sweep, tune } from "../sound/effects.ts";
import type { GameSound } from "../sound/types.ts";

export const flipsideSound: GameSound = {
  id: "flipside",
  name: "Flipside",
  song: {
    name: "Little Kingdoms",
    bpm: 104,
    swing: 0.2,
    look: "A flute over soft chords, a small marching band far away",
    voices: { lead: "flute", keys: "stab", drums: "pop" },
    sections: [
      { bars: "A", lead: false, drums: false },
      { bars: "A", lead: true, drums: true },
      { bars: "B", lead: true, drums: true },
      { bars: "A", lead: true, drums: true, bells: true },
      { bars: "B", lead: true, drums: true, bells: true },
    ],
    A: {
      chords: [
        "G3 B3 D4/G2",
        "E3 G3 B3/E2",
        "C3 E3 G3/C2",
        "D3 F#3 A3/D2",
        "G3 B3 D4/G2",
        "E3 G3 B3/E2",
        "C3 E3 G3/C2",
        "D3 F#3 A3/D2",
      ],
      lead: "D5 - - B4 G4 - A4 B4 | E5 - - D5 B4 - . . | C5 - E5 - G5 - E5 - | D5 - - - A4 - . . | D5 - - B4 G4 - A4 B4 | E5 - G5 - F#5 E5 D5 - | C5 - - E5 D5 - C5 - | D5 - - - - - . .",
    },
    B: {
      chords: [
        "C3 E3 G3/C2",
        "G3 B3 D4/G2",
        "A3 C4 E4/A2",
        "D3 F#3 A3/D2",
        "C3 E3 G3/C2",
        "G3 B3 D4/G2",
        "D3 F#3 A3/D2",
        "G3 B3 D4/G2",
      ],
      lead: "E5 - G5 - E5 - C5 - | D5 - - B4 D5 - . . | C5 - E5 - A5 - G5 E5 | F#5 - - D5 A4 - . . | G5 - - E5 C5 - E5 - | D5 - B4 - G4 - B4 - | A4 - D5 - F#5 - E5 D5 | G5 - - - - - . .",
    },
  },
  effects: {
    flip: {
      name: "Hex turns over",
      play: (o, t) => {
        hiss(o, t, { from: 500, to: 1800, dur: 0.22, gain: 0.3, attack: 0.05 });
        sweep(o, t + 0.36, { from: 200, to: 90, dur: 0.12, gain: 0.6 });
      },
    },
    capture: {
      name: "Place taken",
      play: (o, t) =>
        tune(o, t, ["G4", "B4", "D5"], 0.08, { type: "triangle", dur: 0.25, gain: 0.25 }),
    },
    hire: {
      name: "Unit joins",
      play: (o, t) => tune(o, t, ["D5", "G5"], 0.09, { type: "triangle", dur: 0.2, gain: 0.25 }),
    },
    arrow: {
      name: "Arrow",
      play: (o, t) => hiss(o, t, { from: 2600, to: 900, dur: 0.12, gain: 0.25 }),
    },
    hit: {
      name: "Blow",
      play: (o, t) => sweep(o, t, { from: 300, to: 120, dur: 0.08, gain: 0.45 }),
    },
    gems: {
      name: "Gems in the bank",
      play: (o, t) =>
        tune(o, t, ["G5", "B5", "D6", "G6"], 0.07, { type: "sine", dur: 0.35, gain: 0.25 }),
    },
    robbed: {
      name: "Caravan robbed",
      play: (o, t) =>
        tune(o, t, ["E5", "D#5", "B4"], 0.1, { type: "square", dur: 0.18, gain: 0.12 }),
    },
    wall: {
      name: "Wall falls",
      play: (o, t) => {
        tune(o, t, ["D4", "D4", "G4"], 0.16, { type: "sawtooth", dur: 0.3, gain: 0.14 });
        hiss(o, t + 0.1, { from: 700, to: 120, dur: 0.8, gain: 0.5 });
        sweep(o, t + 0.1, { from: 120, to: 45, dur: 0.6, gain: 0.7 });
      },
    },
    dragon: {
      name: "Dragon",
      play: (o, t) => {
        sweep(o, t, { type: "sawtooth", from: 90, to: 210, dur: 0.5, gain: 0.25, attack: 0.1 });
        sweep(o, t + 0.5, { type: "sawtooth", from: 210, to: 60, dur: 0.8, gain: 0.3 });
        hiss(o, t + 0.3, { from: 400, to: 1400, dur: 1, gain: 0.3, attack: 0.2 });
      },
    },
  },
};
