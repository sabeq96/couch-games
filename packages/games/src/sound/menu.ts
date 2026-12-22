import { sweep, tune } from "./effects.ts";
import type { GameSound } from "./types.ts";

export const menuSound: GameSound = {
  id: "menu",
  name: "Menu",
  song: {
    name: "Living Room Lights",
    bpm: 80,
    swing: 0.3,
    look: "Slow electric piano, soft lead, brushed drums",
    voices: { lead: "flute", keys: "epiano", drums: "soft" },
    sections: [
      { bars: "A", lead: false, drums: false },
      { bars: "A", lead: true, drums: true },
      { bars: "B", lead: true, drums: true },
      { bars: "A", lead: true, drums: true, bells: true },
    ],
    A: {
      chords: [
        "A3 C4 E4 G4/F2",
        "G3 Bb3 D4 E4/E2 G3 A3 C#4 E4/A2",
        "A3 C4 D4 F4/D2",
        "G3 Bb3 C4 Eb4/C2 A3 C4 Eb4 F4/F2",
        "A3 Bb3 D4 F4/Bb1",
        "G3 A3 C4 E4/A2 F3 A3 C4 D4/D2",
        "F3 A3 Bb3 D4/G2",
        "G3 Bb3 C4 E4/C2",
      ],
      lead: "A4 - C5 - E5 - C5 - | D5 - Bb4 - C#5 - - - | F5 - - E5 D5 - A4 - | G4 - Bb4 - A4 - - . | D5 - F5 - A5 - F5 - | E5 - C5 - D5 - - A4 | Bb4 - D5 - F5 - D5 - | E5 - - D5 C5 - - .",
    },
    B: {
      chords: [
        "F3 A3 Bb3 D4/G2",
        "G3 Bb3 C4 E4/C2",
        "G3 A3 C4 E4/A2",
        "F3 A3 C4 D4/D2",
        "F3 A3 Bb3 D4/G2",
        "F3 G3 Bb3 Db4/Bb1",
        "A3 C4 E4 G4/F2",
        "G3 Bb3 C4 E4/C2",
      ],
      lead: "D5 - - F5 D5 - Bb4 - | C5 - - E5 G5 - - . | E5 - - G5 E5 - C5 - | D5 - - - A4 - - . | Bb4 - D5 - F5 - A5 - | G5 - F5 - Db5 - - . | C5 - A4 - E5 - - - | D5 - C5 - - - . .",
    },
  },
  effects: {
    move: {
      name: "Move",
      play: (o, t) => sweep(o, t, { from: 520, to: 600, dur: 0.07, gain: 0.25 }),
    },
    select: {
      name: "Select",
      play: (o, t) => tune(o, t, ["C5", "G5"], 0.07, { dur: 0.2, gain: 0.28 }),
    },
    back: {
      name: "Back",
      play: (o, t) => tune(o, t, ["G4", "C4"], 0.07, { dur: 0.18, gain: 0.3 }),
    },
    join: {
      name: "Player joins",
      play: (o, t) => tune(o, t, ["F4", "A4", "C5", "F5"], 0.075, { dur: 0.3, gain: 0.25 }),
    },
    count: {
      name: "Countdown",
      play: (o, t) => {
        [0, 0.6, 1.2].forEach((d) => sweep(o, t + d, { from: 392, dur: 0.22, gain: 0.3 }));
        tune(o, t + 1.8, ["G5", "C6"], 0, { dur: 0.6, gain: 0.2 });
      },
    },
    win: {
      name: "Winner",
      play: (o, t) => {
        tune(o, t, ["C5", "E5", "G5", "C6"], 0.12, { dur: 0.35, gain: 0.25 });
        tune(o, t + 0.55, ["E5", "G5", "C6"], 0, { dur: 1.1, gain: 0.18 });
      },
    },
  },
};
