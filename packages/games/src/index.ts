export type {
  ControllerLayout,
  DpadInput,
  GameContext,
  GameDefinition,
  GameInstance,
  GameResult,
  Player,
  TiltInput,
} from "./types.ts";

import type { GameDefinition } from "./types.ts";
import { pong } from "./pong/index.ts";

export { pong };
export const games: Array<GameDefinition> = [pong];
