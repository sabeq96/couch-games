import type { Song } from "./types.ts";

export type Voice = "lead" | "keys" | "bells" | "bass" | "kick" | "snare" | "hat" | "stick";
/** One sound of a song: from `t` for `d` ticks, note `n` (empty for drums), as loud as `g` (0…1). */
export interface SongEvent {
  t: number;
  d: number;
  v: Voice;
  n: string;
  g: number;
}
interface Chord {
  notes: Array<string>;
  bass: string;
  /** Eighths into the bar, and how many it lasts. */
  at: number;
  len: number;
}
type Push = (step: number, v: Voice, n: string, d: number, g: number) => void;

export const EIGHTH = 96; // ticks; Tone counts 192 to a quarter note
export const BAR = 8 * EIGHTH;

/** "G3 C4/C2 A3 C4/A1" is two chords in one bar, each written notes/bass. */
function chordsOf(bar: string): Array<Chord> {
  const all = (bar.match(/[^/]+\/\S+/g) ?? []).map((c) => {
    const [n, b] = c.trim().split("/");
    return { notes: n.split(" "), bass: b };
  });
  return all.map((c, i) => ({ ...c, at: (i * 8) / all.length, len: 8 / all.length }));
}

const up = (note: string, by: number) => note.replace(/-?\d+$/, (o) => String(Number(o) + by));

/** Every note of a song: { t, d } in ticks, v = voice, n = note, g = loudness 0…1. */
export function eventsOf(song: Song): Array<SongEvent> {
  const out: Array<SongEvent> = [];
  const add = (step: number, v: Voice, n: string, d: number, g: number): SongEvent => {
    const late = Math.floor(step) % 2 === 1 ? song.swing * EIGHTH : 0;
    return { t: Math.round(step * EIGHTH + late), d: Math.round(d * EIGHTH), v, n, g };
  };
  song.sections.forEach((s, si) => {
    const part = song[s.bars];
    const from = si * 64;
    const push: Push = (step, v, n, d, g) => out.push(add(from + step, v, n, d, g));
    if (s.lead) {
      const steps = part.lead.split("|").flatMap((b) => b.trim().split(/\s+/));
      steps.forEach((n, i) => {
        if (n === "." || n === "-") {
          return;
        }
        let d = 1;
        while (steps[i + d] === "-") {
          d++;
        }
        push(i, "lead", n, d * 0.92, i % 8 === 0 ? 0.9 : 0.75);
        if (s.bells && i % 4 === 0) {
          push(i, "bells", up(n, 1), 1, 0.5);
        }
      });
    }
    part.chords.forEach((bar, b) => {
      for (const c of chordsOf(bar)) {
        const at = b * 8 + c.at;
        keys(song.voices.keys, push, at, c);
        bass(song.voices.keys, push, at, c);
      }
      if (s.drums) {
        drums(song.voices.drums, push, b * 8, b === 7);
      }
    });
  });
  return out.sort((a, b) => a.t - b.t);
}

function keys(kind: Song["voices"]["keys"], push: Push, at: number, c: Chord): void {
  if (kind === "epiano") {
    c.notes.forEach((n, i) => push(at + i * 0.06, "keys", n, c.len * 0.8, 0.55));
    if (c.len === 8) {
      c.notes.slice(1).forEach((n) => push(at + 5, "keys", n, 1.5, 0.35));
    }
  } else if (kind === "stab") {
    for (let i = 1; i < c.len; i += 2) {
      c.notes.forEach((n) => push(at + i, "keys", n, 0.45, 0.5));
    }
  } else if (kind === "koto") {
    const [a, b, d] = c.notes;
    [a, b, d, up(a, 1), d, b, up(a, 1), d].forEach((n, i) =>
      push(at + i, "keys", n, 1, i % 4 === 0 ? 0.7 : 0.45),
    );
  } else {
    const n = [...c.notes, ...c.notes.map((x) => up(x, 1))];
    [0, 2, 1, 3, 4, 3, 5, 2, 0, 2, 1, 3, 6, 3, 5, 4].forEach((k, i) =>
      push(at + i / 2, "keys", n[k], 0.4, i % 4 === 0 ? 0.65 : 0.4),
    );
  }
}

function bass(kind: Song["voices"]["keys"], push: Push, at: number, c: Chord): void {
  if (kind === "stab") {
    for (let i = 0; i < c.len; i += 2) {
      push(at + i, "bass", i % 4 === 0 ? c.bass : up(c.bass, 1), 0.8, 0.8);
    }
  } else if (kind === "koto") {
    push(at, "bass", up(c.bass, 1), 3, 0.7);
    push(at + 5, "bass", up(c.bass, 1), 2, 0.5);
  } else {
    push(at, "bass", c.bass, c.len * 0.45, 0.8);
    push(at + c.len * 0.625, "bass", c.bass, c.len * 0.3, 0.6);
  }
}

function drums(kind: Song["voices"]["drums"], push: Push, at: number, last: boolean): void {
  const hit = (v: Voice, steps: Array<number>, g: number) =>
    steps.forEach((s) => push(at + s, v, "", 0.5, g));
  if (kind === "soft") {
    hit("kick", [0, 5], 0.6);
    hit("snare", [2, 6], 0.3);
    hit("hat", [0, 1, 2, 3, 4, 5, 6, 7], 0.25);
  }
  if (kind === "pop") {
    hit("kick", [0, 3, 4], 0.8);
    hit("snare", last ? [2, 6, 6.5, 7, 7.5] : [2, 6], 0.55);
    hit("hat", [1, 3, 5, 7], 0.5);
  }
  if (kind === "taiko") {
    hit("kick", last ? [0, 3, 4, 6, 6.5, 7] : [0, 3, 4], 1);
    hit("stick", [2, 6, 7], 0.5);
  }
  if (kind === "night") {
    hit("kick", [0, 4], 0.6);
    hit("snare", [2, 6], 0.25);
    hit("hat", [1, 3, 5, 7], 0.3);
  }
}

/** Seconds until the song starts over. */
export const songLength = (song: Song): number => (song.sections.length * 8 * 4 * 60) / song.bpm;

/** The notes that fit the bar being played, so a game can bounce in tune. */
export function chordAt(song: Song, ticks: number): Array<string> {
  const bar = Math.floor(ticks / BAR) % (song.sections.length * 8);
  const all = chordsOf(song[song.sections[bar >> 3].bars].chords[bar % 8]);
  const step = (ticks % BAR) / EIGHTH;
  return all.filter((c) => c.at <= step).at(-1)!.notes;
}
