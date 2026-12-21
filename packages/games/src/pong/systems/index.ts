import type { System } from "@couch/engine";
import { ballMotion } from "./ballMotion.ts";
import { bounces } from "./bounces.ts";
import { ending } from "./ending.ts";
import { paddles } from "./paddles.ts";
import { powerups } from "./powerups.ts";
import { scoring } from "./scoring.ts";
import { serve } from "./serve.ts";

// Same order as the old match step: paddles, serve, ball motion, bounces, power-ups, scoring.
export const systems: Array<System> = [
  paddles,
  serve,
  ballMotion,
  bounces,
  powerups,
  scoring,
  ending,
];
