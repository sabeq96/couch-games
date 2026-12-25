import { flipsideSound } from "../flipside/sound.ts";
import { kartSound } from "../kart/sound.ts";
import { piratesSound } from "../pirates/sound.ts";
import { sumoSound } from "../sumo/sound.ts";
import { volleySound } from "../volley/sound.ts";
import { menuSound } from "./menu.ts";
import type { GameSound } from "./types.ts";

export { makeRoom, playSong } from "./band.ts";
export type { Room } from "./band.ts";
export { createSpeaker } from "./speaker.ts";
export type { Speaker } from "./speaker.ts";
export { chordAt, songLength } from "./song.ts";
export type { SongEvent } from "./song.ts";
export type { Effect, Engine, GameSound, Song } from "./types.ts";

/** The menu's sound and every game's. */
export const sounds: Array<GameSound> = [
  menuSound,
  kartSound,
  sumoSound,
  piratesSound,
  volleySound,
  flipsideSound,
];
