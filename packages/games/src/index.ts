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
  TiltInput,
} from "./types.ts";

export { NO_COLOR, PLAYER_COLORS, playerColor } from "./colors.ts";

import type { SceneGame } from "./couch/index.ts";
import type { GameDefinition } from "./types.ts";
import { kart } from "./kart/index.ts";
import { pong } from "./pong/index.ts";

export { kart, pong };
export const games: Array<GameDefinition> = [pong, kart];
/** The games written as scenes, for the editor. */
export const sceneGames: Array<SceneGame> = [pong];

export {
  Couch,
  LAYOUTS,
  couch,
  couchInput,
  createKeyboard,
  defineCouchGame,
  phoneSource,
} from "./couch/index.ts";
export type { CouchGameOptions, CouchLayout, KeyboardMessage, SceneGame } from "./couch/index.ts";
