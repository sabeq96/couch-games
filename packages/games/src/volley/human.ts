// For tests only: a person with a phone in their hand, to measure how hard the game is for one.
import { BALL, landing, meeting } from "./ball.ts";
import type { Ball } from "./ball.ts";
import { sideOf, startSpot } from "./court.ts";
import type { Spot, Team } from "./court.ts";
import type { VolleyMatch } from "./match.ts";
import { PLAYER } from "./player.ts";
import type { Mode } from "./player.ts";

type Range = readonly [number, number];

/** What sets one person apart from another. */
export interface Skill {
  /** Seconds until what happens on screen is understood. */
  sees: number;
  /** Seconds a press takes to reach the game. */
  lag: number;
  /** Standard deviation of when a button is pressed, in seconds. */
  timing: number;
  /** m by which they misjudge where the ball comes down, on average. */
  judges: number;
  /** Share of that delay they have learnt to make up for. */
  foresees: number;
  /** Radians the thumb is off, as a standard deviation. */
  thumb: number;
}

export const CASUAL: Skill = {
  sees: 0.25,
  lag: 0.06,
  timing: 0.12,
  judges: 0.4,
  foresees: 0.7,
  thumb: 0.26,
};
export const CLUMSY: Skill = {
  sees: 0.35,
  lag: 0.06,
  timing: 0.18,
  judges: 0.6,
  foresees: 0.4,
  thumb: 0.35,
};
export const HANDY: Skill = {
  sees: 0.2,
  lag: 0.06,
  timing: 0.07,
  judges: 0.2,
  foresees: 0.9,
  thumb: 0.15,
};

const HUMAN = {
  /** Seconds between two decisions. */
  thinks: [0.15, 0.35] as Range,
  /** Seconds before they serve. */
  serve: [0.5, 2.2] as Range,
  /** m from where they want to be at which they let go of the stick. */
  there: 0.35,
  /** m either way they misjudge who is nearer to the ball, and under which difference they wait. */
  nearer: 0.7,
  unsure: 1,
  /** Seconds they wait then. */
  hesitates: [0.2, 0.6] as Range,
  /** Share of balls they jump for, by the touches their side has had. */
  attacks: [0.05, 0.4, 0.7],
  /** Share of balls they walk to and slap A at, for good measure. */
  slaps: 0.12,
  /** Share of balls out of reach they dive for. */
  dives: 0.4,
  /** Share of attacks they aim; otherwise the thumb stays as it was. */
  aims: 0.6,
  /** Seconds they hold the stick for it. */
  aimsFor: 0.4,
  /** Seconds before the ball is there at which someone presses A alone. */
  tap: [0.05, 0.6] as Range,
};

const RISE = PLAYER.jump / BALL.gravity;
/** m up at which they want to meet a ball: their hand at the top of a jump. */
const HIT = PLAYER.height + PLAYER.jump ** 2 / (2 * BALL.gravity);

/** A stick as the phone sends it. */
interface Thumb {
  x: number;
  y: number;
}

/** What is on the screen at one moment. */
interface Picture {
  time: number;
  phase: VolleyMatch["phase"];
  server: string;
  ball: Ball;
  /** Changes when the ball is hit. */
  flight: number;
  count: number;
  by: Team | null;
  last: string | null;
  players: Array<{ id: string; team: Team; pos: Spot; mode: Mode }>;
}

function look(match: VolleyMatch, time: number, flight: number): Picture {
  const { ball, touches } = match;
  return {
    time,
    phase: match.phase,
    server: match.server,
    ball: { ...ball, pos: { ...ball.pos }, vel: { ...ball.vel } },
    flight,
    count: touches.count,
    by: touches.team,
    last: touches.last,
    players: match.players.map(({ id, team, pos, mode }) => ({ id, team, pos: { ...pos }, mode })),
  };
}

export interface HumanOptions {
  skill?: Skill;
  /** Share of attacks made with A alone from the sand, once the game says that this works. */
  oneButton?: number;
}

/** Plays the players `ids` as people would; call the result before each update. */
export function createHumans(
  match: VolleyMatch,
  ids: Array<string>,
  random: () => number,
  { skill = CASUAL, oneButton = 0 }: HumanOptions = {},
): (dt: number) => void {
  const between = ([from, to]: Range) => from + random() * (to - from);
  const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  /** Seconds by which they act early to make up for the delay; the rest of it makes them late. */
  const early = (skill.sees + skill.lag) * skill.foresees;

  let time = 0;
  let flight = 0;
  let speed = Number.NaN;
  const film: Array<Picture> = [];

  const people = ids.map((id) => {
    const { team } = match.players.find((p) => p.id === id)!;
    const index = match.players.filter((p) => p.team === team).findIndex((p) => p.id === id);
    const home = startSpot(team, index);
    /** What the thumbs will do, and when it reaches the game. */
    let due: Array<{ at: number; data: { stick?: Thumb; button?: string; down?: boolean } }> = [];
    let next = random() * 0.3;
    let pushed: Array<{ at: number; x: number; z: number }> = [];
    /** About the flight they are looking at. */
    let mind = fresh(-1);
    let serveAt: number | null = null;

    function fresh(of: number) {
      const angle = random() * 2 * Math.PI;
      const off = Math.abs(normal()) * skill.judges * 1.25;
      return {
        flight: of,
        off: { x: Math.cos(angle) * off, z: Math.sin(angle) * off },
        /** How much nearer than they are they take themselves to be. */
        claim: normal() * HUMAN.nearer,
        waits: null as number | null,
        attack: random(),
        alone: random() < oneButton,
        slaps: random() < HUMAN.slaps,
        dives: random() < HUMAN.dives,
        jumped: false,
        landsAt: 0,
        pressed: false,
        jumpOff: normal() * skill.timing,
        hitOff: normal() * skill.timing,
        tap: between(HUMAN.tap),
      };
    }

    const press = (button: "a" | "b", wait = 0) =>
      due.push({
        at: time + skill.lag + Math.max(0, wait),
        data: { button, down: true },
      });
    /** Pushes the stick all the way, for `long` s if given, or lets go of it. */
    const push = (x: number, z: number, long?: number) => {
      const at = time + skill.lag;
      due = due.filter((d) => !d.data.stick || d.at < at);
      const length = Math.hypot(x, z);
      if (length === 0) {
        due.push({ at, data: { stick: { x: 0, y: 0 } } });
        return;
      }
      const way = Math.atan2(z, x) + normal() * skill.thumb;
      due.push({ at, data: { stick: { x: Math.cos(way), y: Math.sin(way) } } });
      if (long !== undefined) {
        due.push({ at: at + long, data: { stick: { x: 0, y: 0 } } });
      }
    };

    /** Where they take themselves to be: what they see, and some of what their thumb has done since. */
    const feel = (seen: Spot): Spot => {
      const own = pushed.reduce((sum, p) => ({ x: sum.x + p.x, z: sum.z + p.z }), { x: 0, z: 0 });
      return { x: seen.x + own.x * skill.foresees, z: seen.z + own.z * skill.foresees };
    };

    const walk = (from: Spot, to: Spot) => {
      const dx = to.x - from.x;
      const dz = to.z - from.z;
      const far = Math.hypot(dx, dz);
      if (far < HUMAN.there) {
        push(0, 0);
      } else {
        push(dx, dz, (far / PLAYER.speed) * Math.max(0.3, 1 + normal() * 0.2));
      }
    };

    const think = (now: Picture) => {
      const me = now.players.find((p) => p.id === id)!;
      const mate = now.players.find((p) => p.team === team && p.id !== id)!;
      const over = team === "left" ? 1 : -1;
      if (now.phase === "serve" && now.server === id) {
        serveAt ??= time + between(HUMAN.serve);
        if (time >= serveAt) {
          push(random() * 2 - 1, random() * 2 - 1);
          press("a", 0.1);
          serveAt = Infinity;
        }
        return;
      }
      serveAt = null;
      if (now.phase !== "rally") {
        push(0, 0);
        return;
      }
      if (mind.flight !== now.flight) {
        mind = fresh(now.flight);
      }
      const at = landing(now.ball);
      const here = feel(me.pos);
      if (me.mode === "air") {
        return; // the thumb is on aiming
      }
      if (sideOf(at.x) !== team) {
        const far = Math.hypot(home.x - here.x, home.z - here.z);
        walk(here, far > 1.5 ? home : here);
        return;
      }
      if (now.last === id) {
        push(0, 0);
        return;
      }
      const away = (p: Spot) => Math.hypot(p.x - at.x, p.z - at.z);
      if (now.last !== mate.id) {
        const lead = away(mate.pos) - away(here) + mind.claim;
        if (lead < 0 && mate.mode !== "down") {
          push(0, 0);
          return;
        }
        if (mind.waits === null) {
          mind.waits = time + (Math.abs(lead) < HUMAN.unsure ? between(HUMAN.hesitates) : 0);
        }
        if (time < mind.waits) {
          return;
        }
      }
      const count = now.by === team ? now.count : 0;
      const meet = meeting(now.ball, HIT) ?? at;
      const high = now.ball.pos.y > HIT || now.ball.vel.y > 0;
      const attacks = high && mind.attack < (HUMAN.attacks[count] ?? 0);
      const to = attacks ? meet : at;
      const spot = { x: to.x + mind.off.x, z: to.z + mind.off.z };
      const far = Math.hypot(spot.x - here.x, spot.z - here.z);
      const down = at.time - early;
      if (attacks && !mind.jumped) {
        const hit = meet.time - early;
        const jump = mind.alone ? hit - mind.tap + mind.jumpOff : hit - RISE + mind.jumpOff;
        if (jump < 0.25 && far < 1.2 && hit > -0.1) {
          mind.jumped = true;
          mind.landsAt = time + Math.max(0, jump) + 2 * RISE;
          if (mind.alone) {
            press("a", jump);
          } else {
            press("b", jump);
            press("a", Math.max(Math.max(0, jump) + 0.1, hit + mind.hitOff));
          }
          if (random() < HUMAN.aims) {
            // Aimed for the moment of the hit, and let go after it.
            const at = time + skill.lag + Math.max(0, jump, hit - HUMAN.aimsFor / 2);
            const way = Math.atan2(random() * 2 - 1, over * (random() * 1.4 - 0.4));
            due.push(
              { at, data: { stick: { x: Math.cos(way), y: Math.sin(way) } } },
              { at: at + HUMAN.aimsFor, data: { stick: { x: 0, y: 0 } } },
            );
          }
          return;
        }
      }
      if (time < mind.landsAt) {
        return;
      }
      if (!mind.pressed && down < 0.35) {
        const reach = far > PLAYER.reach * 1.25;
        if (reach ? mind.dives : mind.slaps) {
          mind.pressed = true;
          push(spot.x - here.x, spot.z - here.z);
          press("a", 0.05 + Math.abs(normal()) * skill.timing);
          return;
        }
      }
      walk(here, spot);
    };

    return (dt: number) => {
      const seen = film.findLast((p) => p.time <= time - skill.sees) ?? film[0];
      if (time >= next) {
        next = time + between(HUMAN.thinks);
        think(seen);
      }
      due.sort((a, b) => a.at - b.at);
      while (due.length > 0 && due[0].at <= time) {
        match.input(id, due.shift()!.data);
      }
      const { stick } = match.players.find((p) => p.id === id)!;
      pushed.push({ at: time, x: stick.x * PLAYER.speed * dt, z: stick.z * PLAYER.speed * dt });
      pushed = pushed.filter((p) => p.at > time - skill.sees);
    };
  });

  return (dt) => {
    if (match.ball.vel.x !== speed) {
      speed = match.ball.vel.x;
      flight++;
    }
    film.push(look(match, time, flight));
    if (film[0].time < time - 1) {
      film.shift();
    }
    for (const play of people) {
      play(dt);
    }
    time += dt;
  };
}
