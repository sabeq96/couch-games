export type ControllerLayout = "stick" | "stick-abx" | "stick-aim" | "stick-aim-bx" | "dpad";
/** `stick` has length ≤ 1, x right and y down the TV. */
export interface StickInput {
  stick: { x: number; y: number };
}
/** Where a held A is dragged: length ≤ 1, x right and y down the TV; zero = not dragged. */
export interface AimInput {
  aim: { x: number; y: number };
}
/** A button on a game's pad, pressed or let go. */
export interface ButtonInput {
  button: "a" | "b" | "x";
  down: boolean;
}
/** The menu's pad: presses only. */
export type DpadInput = { dpad: "up" | "down" | "left" | "right" } | { button: "a" | "b" };

export interface Player {
  id: string;
  name: string;
  index: number;
  color: string; // hex, from the shared player palette
}
export interface GameResult {
  /** Sorted, best first. `name` is set for bots, which the launcher does not know. */
  scores: Array<{ playerId: string; score: number; name?: string }>;
}
export interface GameContext {
  container: HTMLElement;
  players: Array<Player>;
  end(result: GameResult): void;
  /** Plays an effect of the game's sound by its name. Left out, the game is silent. */
  play?: (effect: string) => void;
}
export interface GameInstance {
  input(playerId: string, data: unknown): void;
  stop(): void;
}
export interface GameDefinition {
  id: string;
  name: string;
  minPlayers: number;
  maxPlayers: number;
  controller: ControllerLayout;
  /**
   * How to play, shown on the library screen. Plain text: three panels split by an empty line
   * (controls, the game, what things do), the first line of each its heading.
   */
  manual: string;
  /** The game's box on the shelf: its colour and a CSS `background-image` printed on it. */
  box: { color: string; art: string };
  create(ctx: GameContext): GameInstance;
}
