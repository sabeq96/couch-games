import { SUMO, radiusOf, setMode } from "./sumo.ts";
import type { Wrestler } from "./sumo.ts";

/** Takes hold of a stunned wrestler; `partner` names the other on both of them. */
export function startGrab(by: Wrestler, victim: Wrestler): void {
  setMode(by, "grab");
  setMode(victim, "held");
  for (const [w, other] of [
    [by, victim],
    [victim, by],
  ]) {
    w.partner = other.id;
    w.vel = { x: 0, y: 0 };
    w.knocked = 0;
  }
}

/** Aims with the stick and swings the victim round; true when it is time to throw. */
export function stepGrab(by: Wrestler, victim: Wrestler): boolean {
  const { pull, time, spins, hold } = SUMO.grab;
  if (by.stick.x !== 0 || by.stick.y !== 0) {
    by.heading = Math.atan2(by.stick.y, by.stick.x);
  }
  // Whole turns, so he is in front as he goes.
  const angle = by.heading + 2 * Math.PI * spins * Math.min(1, by.modeTime / time);
  const reach = hold * (radiusOf(by) + radiusOf(victim));
  // He may have been taken from a little way off.
  const near = Math.min(1, by.modeTime / pull);
  victim.pos.x += (by.pos.x + Math.cos(angle) * reach - victim.pos.x) * near;
  victim.pos.y += (by.pos.y + Math.sin(angle) * reach - victim.pos.y) * near;
  victim.heading = angle;
  return by.modeTime >= time - 1e-9;
}

/** Sends the victim flying the way the grabber faces, further the more he has taken. */
export function throwOff(by: Wrestler, victim: Wrestler): void {
  const { far, farMeter, flight } = SUMO.grab;
  const speed = (far + farMeter * victim.meter) / flight;
  victim.vel = { x: Math.cos(by.heading) * speed, y: Math.sin(by.heading) * speed };
  victim.heading = by.heading;
  setMode(victim, "thrown");
  victim.touchedBy = by.id;
  victim.touchedLeft = SUMO.credit;
  by.partner = null;
  setMode(by, "recover");
}

/** Lets the victim go on their own feet; the grabber is free too. */
export function breakGrab(by: Wrestler, victim: Wrestler): void {
  if (by.mode === "grab") {
    setMode(by, "walk");
  }
  setMode(victim, "walk");
  by.partner = victim.partner = null;
}
