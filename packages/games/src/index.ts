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
} from "./types.ts";

export type { Entrant, Game, GameSpec, Match, Stage } from "./game.ts";

export { NO_COLOR, PLAYER_COLORS, playerColor } from "./colors.ts";

import type { Game } from "./game.ts";
import { flipside } from "./flipside/index.ts";
import { kart } from "./kart/index.ts";
import { pirates } from "./pirates/index.ts";
import { sumo } from "./sumo/index.ts";
import { volley } from "./volley/index.ts";

export { flipside, kart, pirates, sumo, volley };
export const games: Array<Game> = [kart, sumo, pirates, volley, flipside];
