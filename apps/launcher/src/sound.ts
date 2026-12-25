import { reactive } from "vue";
import type { Speaker } from "@couch/games/sound";

/**
 * Sound of the TV, on unless someone muted it. Most browsers keep a page silent until someone clicks on
 * it or presses a key.
 */
export const sound = reactive({
  /** The browser does not let the page be heard yet. */
  locked: true,
  muted: localStorage.getItem("couch-muted") === "yes",
});

let speaker: Speaker | null = null;
/** The song asked for, also while there is no speaker to play it. */
let song: string | null = null;

/** Call once the page is open: plays at once if the browser allows it without a click. */
export function startSound(): void {
  const probe = new AudioContext(); // runs by itself only where it may be heard
  probe.addEventListener("statechange", () => {
    if (probe.state === "running") {
      void probe.close();
      void unlockSound();
    }
  });
}

/** Call on the first click or key press. Sound is loaded only then. */
export async function unlockSound(): Promise<void> {
  if (!sound.locked) {
    return;
  }
  sound.locked = false;
  try {
    const { createSpeaker, sounds } = await import("@couch/games/sound");
    speaker = await createSpeaker(sounds);
    speaker.mute(sound.muted);
    speaker.song(song);
  } catch (error) {
    console.error(error);
    sound.locked = true;
  }
}

export function mute(muted: boolean): void {
  sound.muted = muted;
  localStorage.setItem("couch-muted", muted ? "yes" : "no");
  speaker?.mute(muted);
}

/** The song of a game or "menu", until another is asked for. */
export function playSong(id: string): void {
  song = id;
  speaker?.song(id);
}

export function playEffect(id: string, effect: string): void {
  speaker?.effect(id, effect);
}
