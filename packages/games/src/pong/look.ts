import { Color } from "three";
import type { World } from "@couch/engine";
import { NO_COLOR } from "../colors.ts";
import type { PowerUpKind } from "./powerups.ts";
import type { Side } from "./rules.ts";
import { BALL, FIELD, S } from "./rules.ts";

// Shared by Pong's visual scripts.

export const WHITE = "#FFFFFF";
export const COURT = { width: FIELD.width * S, depth: FIELD.height * S }; // world units
export const BALL_R = (BALL.size / 2) * S;
export const PADDLE_TALL = 0.22; // world units; paddles stand up off the floor

// Power-ups are white with a symbol, so they never read as a player colour.
export const KIND_STYLE: Record<PowerUpKind, { symbol: string; label: string }> = {
  speed: { symbol: "»", label: "SPEED" },
  big: { symbol: "▲", label: "BIG PADDLE" },
  small: { symbol: "▼", label: "SMALL PADDLE" },
  multiball: { symbol: "●●", label: "MULTIBALL" },
  shield: { symbol: "▮", label: "SHIELD" },
};

// A colour pushed above 1 so the bloom pass makes it glow.
export function glow(color: string, intensity: number): Color {
  return new Color(color).multiplyScalar(intensity);
}

/** The colour of the player on `side` (first player left, second right). */
export function sideColor(world: World, side: Side): string {
  return world.players[side === "left" ? 0 : 1]?.color ?? NO_COLOR;
}
