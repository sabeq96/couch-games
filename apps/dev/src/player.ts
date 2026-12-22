import { reactive } from "vue";
import { getDraw, getTransport, now, start } from "tone";
import { chordAt, makeRoom, playSong, sounds } from "@couch/games/sound";
import type { Engine, GameSound, Room, SongEvent } from "@couch/games/sound";

/** What the lights on the player stand for. */
export const LIGHTS = ["lead", "keys", "bass", "drums"] as const;
type Light = (typeof LIGHTS)[number];

const FASTER = 1.18;
/** Notes for tuned effects while no song plays. */
const RESTING = ["F3", "A3", "C4", "E4"];

export const player = reactive({
  /** The `id` of the sound whose song plays. */
  playing: null as string | null,
  faster: false,
  /** 0…100. */
  music: 80,
  effects: 80,
  lit: { lead: false, keys: false, bass: false, drums: false },
});

let room: Promise<Room> | null = null;
let takeOff: (() => void) | null = null;
let engine: Engine | null = null;
/** Only the latest press counts when the first one is still getting the room ready. */
let presses = 0;

const soundOf = (id: string): GameSound => sounds.find((s) => s.id === id)!;

/** Call from a click: browsers keep quiet until someone touches the page. */
async function ready(): Promise<Room> {
  await start();
  room ??= makeRoom();
  const r = await room;
  setVolumes(r);
  return r;
}

const level = (percent: number) => (percent / 80) ** 2 * 0.8;

function setVolumes(r: Room): void {
  r.music.gain.rampTo(level(player.music), 0.05);
  r.drums.gain.rampTo(level(player.music), 0.05);
  r.effects.gain.rampTo(level(player.effects) * 1.1, 0.05);
}

export async function applyVolumes(): Promise<void> {
  if (room) {
    setVolumes(await room);
  }
}

function lightOf({ v }: SongEvent): Light {
  switch (v) {
    case "lead":
    case "bells":
      return "lead";
    case "keys":
    case "bass":
      return v;
    default:
      return "drums";
  }
}

function flash(e: SongEvent, time: number): void {
  getDraw().schedule(() => {
    const light = lightOf(e);
    player.lit[light] = true;
    setTimeout(() => (player.lit[light] = false), 90);
  }, time);
}

export async function play(id: string): Promise<void> {
  const press = ++presses;
  const r = await ready();
  if (press !== presses) {
    return;
  }
  clear();
  takeOff = playSong(soundOf(id).song, r, flash);
  getTransport().start("+0.1");
  player.playing = id;
}

export function stop(): void {
  presses++;
  clear();
}

function clear(): void {
  takeOff?.();
  takeOff = null;
  getTransport().stop();
  getTransport().position = 0;
  player.playing = null;
  player.faster = false;
}

export function toggleFaster(): void {
  if (player.playing) {
    player.faster = !player.faster;
    const { bpm } = soundOf(player.playing).song;
    getTransport().bpm.rampTo(bpm * (player.faster ? FASTER : 1), 0.6);
  }
}

export async function playEffect(sound: GameSound, key: string): Promise<void> {
  const { effects } = await ready();
  const notes = player.playing
    ? chordAt(soundOf(player.playing).song, getTransport().ticks)
    : RESTING;
  sound.effects[key].play(effects, now() + 0.01, notes);
}

/** Runs a sound's engine at `level` 0…1; 0 turns it off. */
export async function runEngine(sound: GameSound, level: number): Promise<void> {
  const r = await ready();
  if (level === 0) {
    engine?.stop();
    engine = null;
    return;
  }
  engine ??= sound.engine?.(r.effects) ?? null;
  engine?.set(level);
}
