/** One thing to pick before looking at a game's world, such as its setting. */
export interface PreviewChoice {
  id: string;
  name: string;
  options: Array<{ value: string; name: string }>;
}
export type Picked = Record<string, string>;

export interface PreviewScene {
  /** Moves everything on by `dt` seconds (0 = paused) and draws it. False once the bots are done. */
  update(dt: number): boolean;
  dispose(): void;
}

/** A game's whole world with bots playing in it, drawn by the game's own code, to look around in. */
export interface GamePreview {
  id: string;
  name: string;
  /** What can be picked, given what is picked so far. The first option is the default. */
  choices(picked: Picked): Array<PreviewChoice>;
  create(container: HTMLElement, picked: Picked): PreviewScene;
}

export const VIEW = { free: "free", game: "game" };
/** The choice every preview has: fly around, or see it as players do. */
export const VIEW_CHOICE: PreviewChoice = {
  id: "view",
  name: "Camera",
  options: [
    { value: VIEW.free, name: "Look around" },
    { value: VIEW.game, name: "As in the game" },
  ],
};
