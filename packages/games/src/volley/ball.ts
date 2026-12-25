import { COURT } from "./court.ts";
import { BALL } from "./config.ts";

export { BALL };

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Ball {
  pos: Vec3;
  vel: Vec3;
  gravity: number;
  /** Sideways pull: z acceleration. */
  drift: number;
}

/** Where the ball comes down, and in how many seconds. */
export interface Landing {
  x: number;
  z: number;
  time: number;
}

/**
 * A flight clears the net by `margin` m; its time grows by `step` s until it does, giving up at
 * `longest` s for a ball that is all but in the net.
 */
const CLEARING = { margin: 0.1, step: 0.05, longest: 6 };

/** Seconds until the ball touches the sand; the net changes only where, never when. */
function fallTime({ pos, vel, gravity }: Ball): number {
  const root = Math.sqrt(Math.max(0, vel.y ** 2 + 2 * gravity * (pos.y - BALL.radius)));
  return Math.max(0, (vel.y + root) / gravity);
}

function move({ pos, vel, gravity, drift }: Ball, t: number): void {
  pos.x += vel.x * t;
  pos.y += vel.y * t - (gravity * t * t) / 2;
  pos.z += vel.z * t + (drift * t * t) / 2;
  vel.y -= gravity * t;
  vel.z += drift * t;
}

/**
 * Flies the ball for `dt`, stopping where it meets the net or the sand; says which. Off the net it
 * drops back on the side it came from.
 */
export function stepBall(ball: Ball, dt: number): "net" | "sand" | null {
  const sand = fallTime(ball);
  const end = Math.min(dt, sand);
  const net = -ball.pos.x / ball.vel.x;
  if (net > 0 && net <= end) {
    const height = ball.pos.y + ball.vel.y * net - (ball.gravity * net * net) / 2;
    if (height < COURT.netHeight + BALL.radius) {
      const side = -Math.sign(ball.vel.x);
      move(ball, net);
      ball.pos.x = side * BALL.radius;
      ball.vel.x *= -BALL.netBounce;
      ball.vel.z *= BALL.netBounce;
      return "net";
    }
  }
  move(ball, end);
  return sand <= dt ? "sand" : null;
}

/**
 * What to multiply a flight time by so that a ball lighter or heavier than usual keeps the arc; ask
 * before it is hurried.
 */
export const stretch = ({ gravity }: Ball): number => Math.sqrt(BALL.gravity / gravity);

/**
 * The velocity that takes a ball from `from` onto the sand at `to` in `time` s, making up for its
 * `drift` on the way.
 */
export function launch(
  from: Vec3,
  to: { x: number; z: number },
  time: number,
  gravity: number,
  drift = 0,
): Vec3 {
  return {
    x: (to.x - from.x) / time,
    y: (BALL.radius - from.y) / time + (gravity * time) / 2,
    z: (to.z - from.z) / time - (drift * time) / 2,
  };
}

/** The flight time, `wanted` or longer, with which a launch passes over the net. */
export function clearingTime(
  from: Vec3,
  to: { x: number; z: number },
  wanted: number,
  gravity: number,
): number {
  let time = wanted;
  if (from.x * to.x >= 0) {
    return time;
  }
  const share = from.x / (from.x - to.x); // of the flight, when it is above the net
  const needed = COURT.netHeight + BALL.radius + CLEARING.margin;
  const heightAtNet = (t: number): number =>
    from.y + (BALL.radius - from.y) * share + (gravity * t * t * share * (1 - share)) / 2;
  while (heightAtNet(time) <= needed && time < CLEARING.longest) {
    time += CLEARING.step;
  }
  return time;
}

/**
 * Plays the flight the ball is on in `factor` of the time: the same arc, so what cleared the net still
 * does. It changes the ball's gravity, which whoever launches it next has to put back.
 */
export function hurry(ball: Ball, factor: number): void {
  ball.vel.x /= factor;
  ball.vel.y /= factor;
  ball.vel.z /= factor;
  ball.gravity /= factor ** 2;
  ball.drift /= factor ** 2;
}

/** Where and in how many seconds the falling ball is `height` m up; null if it is not again. */
export function meeting({ pos, vel, gravity, drift }: Ball, height: number): Landing | null {
  const square = vel.y ** 2 + 2 * gravity * (pos.y - height);
  const time = (vel.y + Math.sqrt(Math.max(0, square))) / gravity;
  if (square < 0 || time < 0) {
    return null;
  }
  return { x: pos.x + vel.x * time, z: pos.z + vel.z * time + (drift * time * time) / 2, time };
}

/** Looks ahead to where the ball will touch the sand. */
export function landing(ball: Ball): Landing {
  const flight = { ...ball, pos: { ...ball.pos }, vel: { ...ball.vel } };
  const time = fallTime(flight);
  if (stepBall(flight, time) === "net") {
    stepBall(flight, fallTime(flight));
  }
  return { x: flight.pos.x, z: flight.pos.z, time };
}
