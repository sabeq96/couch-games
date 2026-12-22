export type Team = "left" | "right";

/** A place on the sand. */
export interface Spot {
  x: number;
  z: number;
}

// Metres. x runs along the court with the net at 0, z is depth, toward the camera.
export const COURT = { halfLength: 8, halfWidth: 4, netHeight: 2, chase: 2 }; // chase: m a player may leave the court

export const sideOf = (x: number): Team => (x < 0 ? "left" : "right");

/** Lines are in. */
export const isIn = (x: number, z: number): boolean =>
  Math.abs(x) <= COURT.halfLength && Math.abs(z) <= COURT.halfWidth;

const HALF: Record<Team, number> = { left: -1, right: 1 };
const SERVE_BACK = 0.5; // m behind the end line

/** Where a team's first (`index` 0) or second player waits for the serve. */
export const startSpot = (team: Team, index: number): Spot => ({
  x: (HALF[team] * COURT.halfLength) / 2,
  z: ((index === 0 ? -1 : 1) * COURT.halfWidth) / 2,
});

export const serveSpot = (team: Team): Spot => ({
  x: HALF[team] * (COURT.halfLength + SERVE_BACK),
  z: 0,
});
