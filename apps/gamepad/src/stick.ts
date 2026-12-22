import { throttle } from "./tilt.ts";

export interface Point {
  x: number;
  y: number;
}

export const STICK = {
  deadZone: 0.12, // share of the radius a resting thumb may wander
  sendMs: 33,
};

/** The thumb's offset from where it landed, stopped at the rim (where the knob is drawn). */
export function clampToRadius(origin: Point, point: Point, radius: number): Point {
  const x = point.x - origin.x;
  const y = point.y - origin.y;
  const scale = Math.min(1, radius / (Math.hypot(x, y) || 1));
  return { x: x * scale, y: y * scale };
}

/** Stick value (length ≤ 1, x right, y down), rescaled to start at 0 outside the dead zone. */
export function stickVector(origin: Point, point: Point, radius: number): Point {
  const offset = clampToRadius(origin, point, radius);
  const length = Math.hypot(offset.x, offset.y) / radius;
  if (length <= STICK.deadZone) {
    return { x: 0, y: 0 };
  }
  const scale = (length - STICK.deadZone) / (1 - STICK.deadZone) / (length * radius);
  return { x: offset.x * scale, y: offset.y * scale };
}

/** Throttles positions on their way to the host; the zero on release goes at once. */
export function stickSender(send: (stick: Point) => void) {
  // Read when sending, so a late timer cannot bring back an older position.
  let latest: Point | null = null;
  const flush = throttle(() => {
    if (latest) {
      send(latest);
    }
  }, STICK.sendMs);
  return {
    move(stick: Point) {
      latest = stick;
      flush();
    },
    release() {
      if (latest) {
        latest = null;
        flush.cancel();
        send({ x: 0, y: 0 });
      }
    },
  };
}
