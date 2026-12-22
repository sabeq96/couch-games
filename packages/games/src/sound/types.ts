import type { ToneAudioNode } from "tone";

/** Eight bars. Chords are "notes/bass", one or two per bar; the lead is eight eighths per bar,
 * bars split by "|", with "-" holding the note and "." resting. */
export interface SongPart {
  chords: Array<string>;
  lead: string;
}

/** A track as plain data. `band.ts` plays it. */
export interface Song {
  name: string;
  /** What it sounds like, in a few words. */
  look: string;
  bpm: number;
  /** How late every second eighth comes, 0…1 of an eighth. */
  swing: number;
  voices: {
    lead: "flute" | "pulse" | "bamboo" | "glow";
    keys: "epiano" | "stab" | "koto" | "arp";
    drums: "soft" | "pop" | "taiko" | "night";
  };
  /** The parts in playing order, and who joins in. It loops. */
  sections: Array<{ bars: "A" | "B"; lead: boolean; drums: boolean; bells?: boolean }>;
  A: SongPart;
  B: SongPart;
}

export interface Effect {
  name: string;
  /** Plays at time `t`. `notes` are those of the music right now, for effects that sound in tune. */
  play(out: ToneAudioNode, t: number, notes: ReadonlyArray<string>): void;
}

/** A sound that runs until stopped; `set` takes 0…1. */
export interface Engine {
  set(level: number): void;
  stop(): void;
}

/** Everything one game, or the menu, can be heard doing. */
export interface GameSound {
  id: string;
  name: string;
  song: Song;
  effects: Record<string, Effect>;
  engine?: (out: ToneAudioNode) => Engine;
}
