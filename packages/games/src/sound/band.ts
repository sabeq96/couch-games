import {
  Chorus,
  FMSynth,
  FeedbackDelay,
  Filter,
  Gain,
  Limiter,
  MembraneSynth,
  NoiseSynth,
  Part,
  PolySynth,
  Reverb,
  Synth,
  Ticks,
  Vibrato,
  getTransport,
} from "tone";
import type { ToneAudioNode } from "tone";
import type { SongEvent } from "./song.ts";
import { BAR, eventsOf } from "./song.ts";
import type { Song } from "./types.ts";

/** Where sounds go: connect to one of its three inputs. */
export interface Room {
  music: Gain;
  drums: Gain;
  effects: Gain;
  dispose(): void;
}

/** The sound everything shares: warm and slightly wobbly like an old tape, then a small room. */
export async function makeRoom(): Promise<Room> {
  const out = new Limiter(-1.5).toDestination();
  const reverb = new Reverb({ decay: 2.2, preDelay: 0.02, wet: 0.2 }).connect(out);
  await reverb.ready;
  const tape = new Vibrato({ frequency: 0.7, depth: 0.05, maxDelay: 0.005 }).connect(reverb);
  const warm = new Filter({ frequency: 5200, type: "lowpass", rolloff: -12 }).connect(tape);
  const music = new Gain(0.8).connect(warm);
  const drums = new Gain(0.8).connect(reverb); // drums skip the wobble
  const effects = new Gain(0.9).connect(reverb);
  return {
    music,
    drums,
    effects,
    dispose: () => [music, drums, effects, warm, tape, reverb, out].forEach((n) => n.dispose()),
  };
}

const LEADS = {
  flute: () =>
    new Synth({
      volume: -11,
      oscillator: { type: "triangle" },
      envelope: { attack: 0.04, decay: 0.2, sustain: 0.7, release: 0.3 },
    }),
  pulse: () =>
    new Synth({
      volume: -15,
      oscillator: { type: "pulse", width: 0.5 },
      envelope: { attack: 0.008, decay: 0.15, sustain: 0.55, release: 0.08 },
    }),
  bamboo: () =>
    new Synth({
      volume: -13,
      oscillator: { type: "sine2" },
      envelope: { attack: 0.07, decay: 0.2, sustain: 0.8, release: 0.35 },
      portamento: 0.04,
    }),
  glow: () =>
    new Synth({
      volume: -7,
      oscillator: { type: "fatsawtooth", count: 3, spread: 18 },
      envelope: { attack: 0.06, decay: 0.3, sustain: 0.5, release: 0.6 },
    }),
};

/** A plucked or struck string. */
const pluck = (volume: number, harmonicity: number, bite: number, decay: number, sustain = 0) => {
  const synth = new PolySynth(FMSynth, {
    volume,
    harmonicity,
    modulationIndex: bite,
    envelope: { attack: 0.004, decay, sustain, release: 0.4 },
    modulationEnvelope: { attack: 0.002, decay: decay / 3, sustain: 0, release: 0.1 },
  });
  synth.maxPolyphony = 24;
  return synth;
};
/** A short, square, old-console blip. */
const blip = (volume: number, decay: number, sustain: number, release: number) => {
  const synth = new PolySynth(Synth, {
    volume,
    oscillator: { type: "square" },
    envelope: { attack: 0.004, decay, sustain, release },
  });
  synth.maxPolyphony = 24;
  return synth;
};
const KEYS = {
  epiano: () => pluck(-6, 2, 1.6, 1.8, 0.3),
  koto: () => pluck(-3, 3, 3, 1.1),
  arp: () => blip(-10, 0.16, 0.05, 0.15),
  stab: () => blip(-13, 0.12, 0.2, 0.05),
};

/**
 * Puts a song on Tone's transport, which the caller starts and stops. `onEvent` hears every note
 * as it is scheduled. Returns a way to take the song off again.
 */
export function playSong(
  song: Song,
  room: Room,
  onEvent?: (e: SongEvent, time: number) => void,
): () => void {
  const made: Array<{ dispose(): object }> = [];
  const keep = <T extends { dispose(): object }>(node: T): T => {
    made.push(node);
    return node;
  };
  const soften = (hz: number, to: ToneAudioNode) => keep(new Filter(hz, "lowpass")).connect(to);

  const { voices } = song;
  const echo = keep(
    new FeedbackDelay({ delayTime: 45 / song.bpm, feedback: 0.25, wet: 0.18 }),
  ).connect(room.music);
  const sway = keep(
    new Vibrato({ frequency: 5, depth: voices.lead === "bamboo" ? 0.12 : 0.06 }),
  ).connect(echo);
  const lead = keep(LEADS[voices.lead]()).connect(soften(2600, sway));
  const chorus = keep(new Chorus({ frequency: 0.8, delayTime: 3.5, depth: 0.4, wet: 0.4 }))
    .connect(room.music)
    .start();
  const keys = keep(KEYS[voices.keys]()).connect(
    soften(voices.keys === "arp" ? 1500 : 2200, chorus),
  );
  const bells = keep(pluck(-6, 4, 1.2, 0.7)).connect(echo);
  const bass = keep(
    new Synth({
      volume: -10,
      oscillator: { type: "triangle" },
      envelope: { attack: 0.01, decay: 0.3, sustain: 0.6, release: 0.08 },
    }),
  ).connect(soften(900, room.music));

  const taiko = voices.drums === "taiko";
  const kick = keep(
    new MembraneSynth({
      volume: -6,
      octaves: taiko ? 2.2 : 4,
      pitchDecay: taiko ? 0.07 : 0.03,
      envelope: { attack: 0.002, decay: taiko ? 0.6 : 0.25, sustain: 0, release: 0.1 },
    }),
  ).connect(room.drums);
  const stick = keep(
    new MembraneSynth({
      volume: -15,
      octaves: 1,
      pitchDecay: 0.01,
      envelope: { attack: 0.001, decay: 0.07, sustain: 0, release: 0.02 },
    }),
  ).connect(room.drums);
  const noise = (volume: number, decay: number, type: "bandpass" | "highpass", hz: number) =>
    keep(
      new NoiseSynth({ volume, envelope: { attack: 0.002, decay, sustain: 0, release: 0.02 } }),
    ).connect(keep(new Filter(hz, type)).connect(room.drums));
  const snare = noise(-13, 0.13, "bandpass", 1700);
  const hat = noise(-24, 0.04, "highpass", 6500);

  const play = (e: SongEvent, time: number): void => {
    const length = Ticks(e.d).toSeconds();
    switch (e.v) {
      case "lead":
        lead.triggerAttackRelease(e.n, length, time, e.g);
        break;
      case "keys":
        keys.triggerAttackRelease(e.n, length, time, e.g);
        break;
      case "bells":
        bells.triggerAttackRelease(e.n, length, time, e.g);
        break;
      case "bass":
        bass.triggerAttackRelease(e.n, length, time, e.g);
        break;
      case "kick":
        kick.triggerAttackRelease(taiko ? "E2" : "C2", 0.2, time, e.g);
        break;
      case "stick":
        stick.triggerAttackRelease("A4", 0.05, time, e.g);
        break;
      case "snare":
        snare.triggerAttackRelease(0.1, time, e.g);
        break;
      case "hat":
        hat.triggerAttackRelease(0.03, time, e.g);
        break;
    }
  };

  getTransport().bpm.value = song.bpm;
  const part = keep(
    new Part(
      (time, e: SongEvent) => {
        play(e, time);
        onEvent?.(e, time);
      },
      eventsOf(song).map((e) => ({ ...e, time: `${e.t}i` })),
    ),
  );
  part.loop = true;
  part.loopEnd = `${song.sections.length * 8 * BAR}i`;
  part.start(0);
  return () => {
    part.stop();
    made.reverse().forEach((n) => n.dispose());
  };
}
