import type { ScriptRegistry } from "@couch/engine";
import { Arena } from "./Arena.ts";
import { Ball } from "./Ball.ts";
import { CourtCamera } from "./CourtCamera.ts";
import { Hud } from "./Hud.ts";
import { Match } from "./Match.ts";
import { Paddle } from "./Paddle.ts";
import { PowerUp } from "./PowerUp.ts";
import { Shield } from "./Shield.ts";
import { Sparks } from "./Sparks.ts";
import { Trail } from "./Trail.ts";

export const scripts: ScriptRegistry = {
  Match,
  Paddle,
  Ball,
  PowerUp,
  Shield,
  Arena,
  CourtCamera,
  Trail,
  Sparks,
  Hud,
};
