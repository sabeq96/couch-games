export type ControllerLayout = "tilt" | "dpad" | "kart";
export interface TiltInput {
  tilt: number; // -1…1
}
export interface SmashInput {
  button: "smash";
}
export type Direction = "up" | "down" | "left" | "right";
/** `down` is false when let go. Two directions held at once are a diagonal. */
export type DpadInput = { dpad: Direction; down: boolean } | { button: "a" | "b"; down: boolean };
export type KartButton = "gas" | "brake" | "item";
export type KartInput = TiltInput | { button: KartButton; down: boolean };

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
