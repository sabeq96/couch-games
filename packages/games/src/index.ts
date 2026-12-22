export type {
  ControllerLayout,
  DpadInput,
  GameContext,
  GameDefinition,
  GameInstance,
  GameResult,
  KartButton,
  KartInput,
  Player,
  SmashInput,
  StickInput,
  TiltInput,
} from "./types.ts";

export { NO_COLOR, PLAYER_COLORS, playerColor } from "./colors.ts";

import type { GameDefinition } from "./types.ts";
import { kart } from "./kart/index.ts";
import { pong } from "./pong/index.ts";
import { sumo } from "./sumo/index.ts";

export { kart, pong, sumo };
export const games: Array<GameDefinition> = [pong, kart, sumo];
