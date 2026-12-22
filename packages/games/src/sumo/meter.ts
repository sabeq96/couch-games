import { SUMO, setMode } from "./sumo.ts";
import type { Wrestler } from "./sumo.ts";

/** How much faster a hit sends a wrestler with this meter than it would by itself. */
export function knockback(meter: number): number {
  return SUMO.meter.base + SUMO.meter.gain * meter;
}

/** Fills the meter by `amount`; true when that filled it, and it has dropped back. */
export function addMeter(w: Wrestler, amount: number): boolean {
  w.meter += amount;
  if (w.meter < 1) {
    return false;
  }
  w.meter = SUMO.meter.after;
  return true;
}

/** Leaves him sliding as he goes, unable to steer for a while. */
export function stun(w: Wrestler): void {
  setMode(w, "stunned");
  w.knocked = Math.hypot(w.vel.x, w.vel.y) / SUMO.grip.knocked;
}
