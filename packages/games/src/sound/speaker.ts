import { getTransport, now, start } from "tone";
import type { Room } from "./band.ts";
import { makeRoom, playSong } from "./band.ts";
import { chordAt } from "./song.ts";
import type { GameSound } from "./types.ts";

/** Music stays under the effects, which say what just happened. */
const LEVEL = { music: 0.4, effects: 0.9 };
/** s before the same effect may sound again, so that a pile-up is not a roar. */
const GAP = 0.09;
/** Notes for tuned effects while no song plays. */
const RESTING = ["F3", "A3", "C4", "E4"];

export interface Speaker {
  /** Plays the song of the sound `id` on and on, in place of the one before; null for silence. */
  song(id: string | null): void;
  /** Plays one effect of the sound `id`; one it does not have is silence. */
  effect(id: string, name: string): void;
  mute(muted: boolean): void;
}

/** What the TV sounds like. Make it after a click or a key press: browsers are silent until then. */
export async function createSpeaker(sounds: ReadonlyArray<GameSound>): Promise<Speaker> {
  await start();
  const room: Room = await makeRoom();
  const last = new Map<string, number>();
  let playing: GameSound | null = null;
  let takeOff: (() => void) | null = null;

  const mute = (muted: boolean) => {
    const by = muted ? 0 : 1;
    room.music.gain.rampTo(LEVEL.music * by, 0.05);
    room.drums.gain.rampTo(LEVEL.music * by, 0.05);
    room.effects.gain.rampTo(LEVEL.effects * by, 0.05);
  };
  mute(false);

  return {
    mute,
    song(id) {
      const next = sounds.find((s) => s.id === id) ?? null;
      if (next === playing) {
        return;
      }
      takeOff?.();
      takeOff = null;
      getTransport().stop();
      getTransport().position = 0;
      playing = next;
      if (next) {
        takeOff = playSong(next.song, room);
        getTransport().start("+0.1");
      }
    },
    effect(id, name) {
      const effect = sounds.find((s) => s.id === id)?.effects[name];
      const time = now();
      const key = `${id} ${name}`;
      if (!effect || time - (last.get(key) ?? -Infinity) < GAP) {
        return;
      }
      last.set(key, time);
      const notes = playing ? chordAt(playing.song, getTransport().ticks) : RESTING;
      effect.play(room.effects, time + 0.01, notes);
    },
  };
}
