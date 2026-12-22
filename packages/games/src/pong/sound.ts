import { hiss, hz, sweep } from "../sound/effects.ts";
import type { GameSound } from "../sound/types.ts";

export const pongSound: GameSound = {
  id: "pong",
  name: "Pong",
  song: {
    name: "Night Bounce",
    bpm: 106,
    swing: 0,
    look: "Glowing arpeggio, airy lead, soft kick",
    voices: { lead: "glow", keys: "arp", drums: "night" },
    sections: [
      { bars: "A", lead: false, drums: false },
      { bars: "A", lead: true, drums: true },
      { bars: "B", lead: true, drums: true },
      { bars: "A", lead: true, drums: true, bells: true },
    ],
    A: {
      chords: [
        "F3 A3 C4 E4/D2",
        "F3 A3 Bb3 D4/Bb1",
        "E3 A3 C4 E4/F2",
        "E3 G3 C4 D4/C2",
        "F3 A3 C4 E4/D2",
        "F3 A3 Bb3 D4/Bb1",
        "E3 A3 C4 E4/F2",
        "E3 G3 C4 D4/C2",
      ],
      lead: "A4 - - - F5 - E5 - | D5 - - - - - . . | C5 - - - A5 - G5 - | E5 - - - - - . . | F5 - - E5 D5 - A4 - | D5 - - F5 - - . . | E5 - - C5 A4 - C5 - | G4 - - - - - . .",
    },
    B: {
      chords: [
        "F3 G3 Bb3 D4/G2",
        "E3 G3 A3 C4/A2",
        "F3 A3 Bb3 D4/Bb1",
        "E3 G3 C4 D4/C2",
        "F3 G3 Bb3 D4/G2",
        "E3 G3 A3 C4/A2",
        "F3 A3 C4 E4/D2",
        "F3 A3 C4 E4/D2",
      ],
      lead: ". . Bb4 D5 F5 - D5 - | E5 - C5 - - - . . | . . D5 F5 A5 - F5 - | G5 - E5 - - - . . | Bb5 - A5 G5 F5 - D5 - | E5 - G5 - C5 - - - | D5 - - - - - . . | . . . . . . . .",
    },
  },
  effects: {
    paddle: {
      name: "Paddle",
      play: (o, t, notes) => {
        const f = hz(notes[0]) * 2;
        sweep(o, t, { from: f, dur: 0.22, gain: 0.35 });
        sweep(o, t, { type: "sine", from: f * 2, dur: 0.1, gain: 0.12 });
      },
    },
    wall: {
      name: "Wall",
      play: (o, t, notes) =>
        sweep(o, t, { type: "sine", from: hz(notes[2]) * 2, dur: 0.15, gain: 0.25 }),
    },
    smash: {
      name: "Smash",
      play: (o, t, notes) => {
        sweep(o, t, {
          type: "sawtooth",
          from: hz(notes[0]) * 4,
          to: hz(notes[0]),
          dur: 0.3,
          gain: 0.14,
        });
        hiss(o, t, { from: 3000, to: 500, dur: 0.25, gain: 0.35 });
      },
    },
    point: {
      name: "Point",
      play: (o, t, notes) =>
        notes
          .slice(0, 4)
          .forEach((n, i) => sweep(o, t + i * 0.08, { from: hz(n) * 2, dur: 0.45, gain: 0.2 })),
    },
  },
};
