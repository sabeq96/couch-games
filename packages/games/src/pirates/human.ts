import { course } from "./bots.ts";
import { CHESTS } from "./chests.ts";
import type { ChestKind } from "./chests.ts";
import type { PirateMatch } from "./match.ts";
import { BATH, SEA } from "./sea.ts";
import { PIRATES, angleDelta } from "./ship.ts";
import type { Vec2 } from "./ship.ts";

// Only for tests: people at their first match, sailing through `match.input` as a phone does.

const DEG = Math.PI / 180;

export interface Skill {
  /** s until they take in what is on the TV. */
  see: number;
  /** s that a button comes too late, and as much either way. */
  late: number;
  /** Standard deviation of where they point the stick and drag A, rad. */
  stick: number;
  aim: number;
}

export const CASUAL: Skill = { see: 0.25, late: 0.12, stick: 15 * DEG, aim: 12 * DEG };
export const CLUMSY: Skill = { see: 0.35, late: 0.18, stick: 25 * DEG, aim: 25 * DEG };
export const GOOD: Skill = { see: 0.2, late: 0.06, stick: 8 * DEG, aim: 6 * DEG };

const HUMAN = {
  /** s from the phone to the match. */
  lag: 0.06,
  /** s between two decisions, and that one sticks to a plan. */
  look: [0.3, 0.5],
  plan: [2.5, 5],
  /** Share of the looks at which the stick is let go. */
  idle: 0.06,
  /** m from which they fire, how far off a side (rad) they still find right, and fire anyway. */
  range: 11,
  beside: 50 * DEG,
  anyway: 0.25,
  /** Share of shots that are only tapped, and of drags that lead the target at all. */
  tap: 0.6,
  leads: 0.5,
  /** px the thumb rolls in a tap; the pad takes more than `still` of `radius` for a drag. */
  roll: 4,
  still: 0.12,
  radius: 64,
  /** They ram what is this near (m) and this far off the bow (rad), and hold B up to `hold` s. */
  ram: { near: 9, angle: 35 * DEG, bar: 0.3, hold: 1.4 },
};

/** What somebody did, to be matched with what came of it. */
export type Deed = "tap" | "aim" | "ram";

interface Seen {
  time: number;
  ships: Array<{
    id: string;
    pos: Vec2;
    vel: Vec2;
    heading: number;
    ram: number;
    out: boolean;
  }>;
  chests: Array<{ kind: ChestKind; holder: string | null; pos: Vec2 }>;
}

const apart = (a: Vec2, b: Vec2) => Math.hypot(b.x - a.x, b.y - a.y);
const angleTo = (a: Vec2, b: Vec2) => Math.atan2(b.y - a.y, b.x - a.x);
const toward = (angle: number): Vec2 => ({ x: Math.cos(angle), y: Math.sin(angle) });

const look = (match: PirateMatch): Seen => ({
  time: match.time,
  ships: match.ships.map((s) => ({
    id: s.id,
    pos: { ...s.pos },
    vel: { ...s.vel },
    heading: s.heading,
    ram: s.ram,
    out: s.sunk > 0 || s.air > 0,
  })),
  chests: match.chests.map(({ kind, holder, pos }) => ({ kind, holder, pos: { ...pos } })),
});

/** Plays the ships `ids`; call the result before each update. `did` hears of what takes effect. */
export function createHumans(
  match: PirateMatch,
  ids: ReadonlyArray<string>,
  skill: Skill,
  random: () => number,
  did: (id: string, deed: Deed) => void = () => {},
): (dt: number) => void {
  const between = ([from, to]: Array<number>) => from + random() * (to - from);
  const off = (sd: number) =>
    sd * Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  const press = () => Math.max(0, skill.late + off(skill.late));

  let past: Array<Seen> = [];
  /** What the TV showed when it got through to them. */
  const seen = () => past[0];

  const people = ids.map((id) => {
    let queue: Array<{ at: number; act: () => void }> = [];
    let next = between(HUMAN.look);
    let plan = { until: 0, style: 0, chest: null as ChestKind | null, spot: { x: 0, y: 0 } };
    let firing = 0; // until when a shot keeps them busy
    let holding = 0; // since when B is down, 0 = up

    const after = (wait: number, act: () => void) => queue.push({ at: match.time + wait, act });
    /** Reaches the match a little later. */
    const send = (data: unknown, act?: () => void) =>
      after(HUMAN.lag, () => {
        match.input(id, data);
        act?.();
      });
    const letGo = (deed: Deed) => {
      after(HUMAN.lag, () => {
        const { length } = match.shots;
        match.input(id, { button: "a", down: false });
        if (match.shots.length > length) {
          did(id, deed);
        }
      });
    };
    const mine = () => seen().ships.find((s) => s.id === id)!;
    const others = () =>
      seen()
        .ships.filter((s) => s.id !== id && !s.out)
        .sort((a, b) => apart(mine().pos, a.pos) - apart(mine().pos, b.pos));

    function tap() {
      send({ button: "a", down: true });
      const roll = { x: off(HUMAN.roll) / HUMAN.radius, y: off(HUMAN.roll) / HUMAN.radius };
      const far = Math.hypot(roll.x, roll.y);
      after(0.1, () => {
        if (far > HUMAN.still) {
          const k = (far - HUMAN.still) / (1 - HUMAN.still) / far;
          send({ aim: { x: roll.x * k, y: roll.y * k } });
        }
        letGo("tap");
      });
    }

    function drag(foe: string) {
      const lead = random() < HUMAN.leads ? random() : 0;
      const point = () => {
        const to = seen().ships.find((s) => s.id === foe)!;
        const flight = (lead * apart(mine().pos, to.pos)) / PIRATES.shot.speed;
        const there = { x: to.pos.x + to.vel.x * flight, y: to.pos.y + to.vel.y * flight };
        send({ aim: toward(angleTo(mine().pos, there) + off(skill.aim)) });
      };
      send({ button: "a", down: true });
      after(0.15, point);
      const hold = 0.4 + press();
      after(hold, () => {
        point();
        letGo("aim");
      });
      firing = match.time + hold;
    }

    /** Makes up their mind what to go for: the best thing at a glance. */
    function decide() {
      const worth = ({ kind, pos }: Seen["chests"][number]) =>
        ((0.5 + random()) * CHESTS[kind].points) / (3 + apart(mine().pos, pos));
      const best = seen()
        .chests.filter((c) => c.holder !== id)
        .sort((a, b) => worth(b) - worth(a))
        .at(0);
      const [foe] = others();
      const spots = Array.from({ length: 5 }, () => ({
        x: (random() - 0.5) * (SEA.width - 8),
        y: (random() - 0.5) * (SEA.height - 8),
      }));
      const rich = seen().chests.filter((c) => c.holder === id).length >= 2;
      plan = {
        until: match.time + between(HUMAN.plan),
        style: random(),
        chest: rich ? null : (best?.kind ?? null),
        spot: foe ? spots.sort((a, b) => apart(foe.pos, b) - apart(foe.pos, a))[0] : spots[0],
      };
    }

    function think() {
      const me = mine();
      if (me.out) {
        return;
      }
      const wanted = () => seen().chests.find((c) => c.kind === plan.chest);
      if (match.time > plan.until || wanted()?.holder === id) {
        decide();
      }
      const chest = wanted();
      const prey = others().find((s) => s.id === chest?.holder);
      const goal = prey?.pos ?? chest?.pos ?? plan.spot;
      const foe = prey && apart(me.pos, prey.pos) < HUMAN.range ? prey : others().at(0);
      let way = course(me.pos, goal, BATH.islands);

      if (foe) {
        const far = apart(me.pos, foe.pos);
        const side = angleDelta(me.heading, angleTo(me.pos, foe.pos));
        const beside = Math.abs(Math.abs(side) - Math.PI / 2) < HUMAN.beside;
        const ahead = Math.abs(side) < HUMAN.ram.angle && far < HUMAN.ram.near;
        // A third turns a side to whoever they are after, the others go straight for them.
        if (foe === prey && far < HUMAN.range && plan.style > 0.67 && !holding) {
          way = angleTo(me.pos, foe.pos) + ((side < 0 ? 1 : -1) * Math.PI) / 2;
        }
        if (holding) {
          if (Math.abs(side) > Math.PI / 2 || match.time - holding > HUMAN.ram.hold) {
            holding = 0;
            after(press(), () => send({ button: "b", down: false }));
          }
        } else if (ahead && plan.style < 0.67 && me.ram >= HUMAN.ram.bar) {
          holding = match.time;
          after(press(), () => send({ button: "b", down: true }, () => did(id, "ram")));
        } else if (
          match.time > firing &&
          far < HUMAN.range &&
          (beside || random() < HUMAN.anyway)
        ) {
          const wait = press();
          firing = match.time + wait + PIRATES.shot.reload + press();
          after(wait, () => {
            if (random() < HUMAN.tap) {
              tap();
            } else {
              drag(foe.id);
              firing += PIRATES.shot.reload;
            }
          });
        }
      } else if (holding) {
        holding = 0;
        send({ button: "b", down: false });
      }
      send({ stick: random() < HUMAN.idle ? { x: 0, y: 0 } : toward(way + off(skill.stick)) });
    }

    return (dt: number) => {
      const due = queue.filter((q) => q.at <= match.time);
      queue = queue.filter((q) => q.at > match.time);
      due.forEach((q) => q.act());
      next -= dt;
      if (next <= 0) {
        next += between(HUMAN.look);
        think();
      }
    };
  });

  return (dt) => {
    past.push(look(match));
    past = past.filter(
      (p, i) => i === past.length - 1 || past[i + 1].time > match.time - skill.see,
    );
    people.forEach((person) => person(dt));
  };
}
