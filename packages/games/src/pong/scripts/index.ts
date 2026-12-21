import type { ScriptRegistry } from "@couch/engine";
import { Ball } from "./Ball.ts";
import { Match } from "./Match.ts";
import { Paddle } from "./Paddle.ts";
import { PowerUp } from "./PowerUp.ts";
import { Shield } from "./Shield.ts";

export const scripts: ScriptRegistry = { Match, Paddle, Ball, PowerUp, Shield };
