import { hiss, sweep, tune } from "../sound/effects.ts";
import type { GameSound } from "../sound/types.ts";

export const piratesSound: GameSound = {
  id: "pirates",
  name: "Cork Pirates",
  song: {
    name: "Bathtub Shanty",
    bpm: 126,
    swing: 0.35,
    look: "Bouncy flute, warm keys, a deckhand's stomp",
    voices: { lead: "flute", keys: "stab", drums: "pop" },
    sections: [
      { bars: "A", lead: false, drums: true },
      { bars: "A", lead: true, drums: true },
      { bars: "B", lead: true, drums: true },
      { bars: "A", lead: true, drums: true },
      { bars: "B", lead: true, drums: true, bells: true },
    ],
    A: {
      chords: [
        "D3 F3 A3/D2",
        "D3 F3 A3/D2",
        "C3 E3 G3/C2",
        "C3 E3 G3/C2",
        "D3 F3 A3/D2",
        "F3 A3 C4/F2",
        "C3 E3 G3/C2",
        "D3 F3 A3/D2",
      ],
      lead: "D5 - D5 A4 D5 - F5 - | E5 - D5 C5 A4 - . . | C5 - C5 G4 C5 - E5 - | D5 - C5 A4 G4 - . . | D5 - F5 A5 - G5 F5 - | A5 - G5 F5 C5 - F5 - | E5 - G5 - E5 - C5 - | D5 - A4 - D5 - . .",
    },
    B: {
      chords: [
        "F3 A3 C4/F2",
        "C3 E3 G3/C2",
        "D3 F3 A3/D2",
        "A3 C4 E4/A1",
        "G3 B3 D4/G1",
        "F3 A3 C4/F2",
        "C3 E3 G3/C2",
        "D3 F3 A3/D2",
      ],
      lead: "A5 - - F5 A5 - G5 F5 | G5 - - E5 C5 - . . | F5 - - D5 F5 - E5 D5 | E5 - - C5 A4 - . . | B4 - D5 - G5 - D5 - | A5 - - F5 C5 - . . | E5 - E5 F5 G5 - E5 C5 | D5 - - - D5 - . .",
    },
  },
  effects: {
    cork: {
      name: "Cork shot",
      play: (o, t) => {
        sweep(o, t, { type: "sine", from: 260, to: 900, dur: 0.07, gain: 0.6 });
        hiss(o, t + 0.03, { from: 1800, to: 500, dur: 0.14, gain: 0.3 });
      },
    },
    ram: {
      name: "Ram",
      play: (o, t) => {
        sweep(o, t, { from: 190, to: 55, dur: 0.28, gain: 0.8 });
        hiss(o, t, { from: 900, to: 220, dur: 0.16, gain: 0.5 });
        sweep(o, t + 0.09, { from: 320, to: 150, dur: 0.12, gain: 0.25 });
      },
    },
    splash: {
      name: "Splash",
      play: (o, t) => {
        hiss(o, t, { from: 700, to: 2600, dur: 0.3, gain: 0.35, attack: 0.02 });
        sweep(o, t + 0.12, { type: "sine", from: 420, to: 900, dur: 0.08, gain: 0.2 });
      },
    },
    sink: {
      name: "Sinking",
      play: (o, t) => {
        sweep(o, t, { from: 420, to: 90, dur: 1, gain: 0.3, attack: 0.02 });
        for (let i = 0; i < 7; i++) {
          const from = 260 + ((i * 97) % 200);
          sweep(o, t + 0.35 + i * 0.12, {
            type: "sine",
            from,
            to: from * 2,
            dur: 0.09,
            gain: 0.25,
          });
        }
      },
    },
    chest: {
      name: "Chest taken",
      play: (o, t) =>
        tune(o, t, ["D5", "A5", "D6"], 0.07, { type: "triangle", dur: 0.28, gain: 0.25 }),
    },
    duck: {
      name: "Duck",
      play: (o, t) => {
        sweep(o, t, { type: "square", from: 520, to: 900, dur: 0.14, gain: 0.18, attack: 0.02 });
        sweep(o, t + 0.17, {
          type: "square",
          from: 820,
          to: 430,
          dur: 0.24,
          gain: 0.18,
          attack: 0.02,
        });
        hiss(o, t, { from: 900, to: 3200, dur: 0.6, gain: 0.35, attack: 0.05 });
      },
    },
  },
};
