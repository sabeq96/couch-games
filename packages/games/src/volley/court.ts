export type Team = "left" | "right";

// Metres. x runs along the court with the net at 0, z is depth, toward the camera.
export const COURT = { halfLength: 8, halfWidth: 4, netHeight: 2, chase: 2 }; // chase: m a player may leave the court

export const sideOf = (x: number): Team => (x < 0 ? "left" : "right");

/** Lines are in. */
export const isIn = (x: number, z: number): boolean =>
  Math.abs(x) <= COURT.halfLength && Math.abs(z) <= COURT.halfWidth;
