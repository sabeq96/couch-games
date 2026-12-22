export type {
  AimInput,
  ButtonInput,
  ControllerLayout,
  DpadInput,
  GameContext,
  GameDefinition,
  GameInstance,
  GameResult,
  Player,
  StickInput,
  TiltInput,
} from "./types.ts";

export { NO_COLOR, PLAYER_COLORS, playerColor } from "./colors.ts";

import type { GameDefinition } from "./types.ts";
import { kart } from "./kart/index.ts";
import { pirates } from "./pirates/index.ts";
import { pong } from "./pong/index.ts";
import { sumo } from "./sumo/index.ts";
import { volley } from "./volley/index.ts";

export { kart, pirates, pong, sumo, volley };
export const games: Array<GameDefinition> = [pong, kart, sumo, pirates, volley];
