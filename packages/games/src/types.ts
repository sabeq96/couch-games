export type ControllerLayout = "tilt" | "dpad" | "kart" | "stick";
export interface TiltInput {
  tilt: number; // -1…1
}
export interface SmashInput {
  button: "smash";
}
export type DpadInput = { dpad: "up" | "down" | "left" | "right" } | { button: "a" | "b" };
export type KartButton = "gas" | "brake" | "item";
export type KartInput = TiltInput | { button: KartButton; down: boolean };
/** `stick` has length ≤ 1, x right and y down the TV. */
export type StickInput = { stick: { x: number; y: number } } | { button: "dash"; down: boolean };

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
  create(ctx: GameContext): GameInstance;
}
