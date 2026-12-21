export type ControllerLayout = "tilt" | "dpad" | "kart";
export interface TiltInput {
  tilt: number; // -1…1
}
export interface SmashInput {
  button: "smash";
}
export type DpadInput = { dpad: "up" | "down" | "left" | "right" } | { button: "a" | "b" };
export type KartButton = "gas" | "brake" | "item";
export type KartInput = TiltInput | { button: KartButton; down: boolean };

export interface Player {
  id: string;
  name: string;
  index: number;
  color: string; // hex, from the shared player palette
}
export interface GameResult {
  scores: Array<{ playerId: string; score: number }>; // sorted, best first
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
