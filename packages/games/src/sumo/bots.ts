import { NO_COLOR, PLAYER_COLORS } from "../colors.ts";
import { RINGS } from "./arena.ts";
import type { SumoMatch } from "./match.ts";
import { SUMO, angleDelta, canCharge } from "./sumo.ts";
import type { Mode, Vec2, Wrestler } from "./sumo.ts";

export type Temper = "bully" | "turtle" | "trickster";

const TEMPERS: ReadonlyArray<Temper> = ["bully", "turtle", "trickster"];

const NAMES = [
  "Dumpling",
  "Boulder",
  "Pudding",
  "Meatball",
  "Tugboat",
  "Pumpkin",
  "Waffle",
  "Truffle",
  "Haystack",
  "Marshmallow",
];

const CENTRE: Vec2 = { x: 0, y: 0 };
const CORE = RINGS[3];

type Range = readonly [number, number];

const BOT = {
  /** Seconds between looks; it acts on what it saw one look ago. */
  reaction: [0.25, 0.48] as Range,
  /** rad it expects to aim off, either way; attacks go wider, see `miss`. */
  aim: 0.16,
  /** Share of the target's movement it allows for. */
  lead: 0.7,
  /** m it keeps from the edge of the floor that will stay. */
  margin: 0.8,
  /** The same while a ring is cracking, so that a push does not put it back there. */
  clear: 2.6,
  /** s before a ring falls in which it starts no attack: it is busy getting to safety. */
  hush: 2,
  /** Share of the room to the edge it lets a roll use; above 1 a miss rolls off. */
  care: [1, 2.2] as Range,
  /** Chance to get carried away and hold Dash too long, and how long it then holds, s. */
  carriedAway: 0.09,
  tooLong: 1.7,
  /** How much a metre of floor behind a target counts against a metre of distance to him. */
  edge: 1,
  /** m further off a person counts than a bot until the first ring falls, unless he just stands there. */
  person: 6,
  /** s more of prowling at the start of a round, so that everyone can find himself. */
  peace: 2,
  /** m from which it goes for a pickup, and notices a threat. */
  pickupSight: 6,
  threatSight: 7,
  /** rad off its own direction within which a roll or charge counts as a threat. */
  threatAngle: 0.45,
  /** s it digs in for. */
  digIn: [0.5, 0.9] as Range,
  /** s it sidesteps for. */
  dodge: 0.5,
  /** m it keeps between itself and someone with spikes, whatever he does. */
  berth: 4,
  /** m from touching a drum in its way at which it starts to walk round it. */
  bypass: 1.8,
  /** m it plans ahead when it keeps away from spikes. */
  steps: 3,
  /** rad it then turns off straight away from them, at the rim. */
  bend: 1.2,
  /** s: it does not attack where there is room for less. */
  minHold: 0.1,
  /** Share of the way after a bounce it counts on: it never comes off a drum quite as planned. */
  trust: 0.7,
  /** m of room it pretends to have on the core, where nobody can attack safely. */
  lastStand: 8,
  /** rad off within which it lets go. */
  facing: 0.08,
  /** Seconds before it lets go that it turns from where it pretended to aim. */
  turn: 0.45,
  /** rad off that a trickster pretends to aim. */
  feint: 0.9,
};

interface Style {
  /** s of prowling between attacks. */
  rest: Range;
  /** s it charges. */
  hold: Range;
  /** m from which it attacks. */
  range: number;
  /** rad its attacks go wide at most, either way. */
  miss: number;
  /** m within which anyone facing it is a threat, even just walking. */
  wary: number;
  /** Chances to dig in against a threat, else to sidestep; else it does not notice. */
  guard: number;
  dodge: number;
  /** m from the centre it prowls. */
  roam: number;
  /** How far from the best target it may stray, m. */
  whim: number;
}

const STYLES: Record<Temper, Style> = {
  bully: {
    rest: [0.2, 1],
    hold: [0.5, 1.05],
    range: 7,
    miss: 0.65,
    wary: 0,
    guard: 0.1,
    dodge: 0.25,
    roam: 6,
    whim: 1,
  },
  turtle: {
    rest: [0.8, 2],
    hold: [0.4, 0.8],
    range: 5,
    miss: 0.8,
    wary: 3,
    guard: 0.85,
    dodge: 0.1,
    roam: 2.5,
    whim: 4,
  },
  trickster: {
    rest: [0.4, 1.4],
    hold: [0.6, 1],
    range: 7,
    miss: 0.16,
    wary: 0,
    guard: 0.1,
    dodge: 0.5,
    roam: 6,
    whim: 4,
  },
};

/** What a bot remembers of a wrestler. */
interface Sight {
  id: string;
  pos: Vec2;
  vel: Vec2;
  heading: number;
  mode: Mode;
  spikes: number;
}

/** A way to roll, and how far that may go before the edge, m. */
interface Aim {
  heading: number;
  room: number;
}

/** A charge under way. */
interface Charge {
  heading: number;
  /** s it holds Dash: `wish`, or less where there is no room for that. */
  hold: number;
  wish: number;
  /** Share of the room it dares to use. */
  care: number;
  /** rad off: always, and until just before it lets go. */
  error: number;
  feint: number;
  guard: boolean;
}

interface Bot {
  me: Wrestler;
  temper: Temper;
  /** Seconds until the next look. */
  look: number;
  /** The look it acts on, and the one before it can. */
  seen: Array<Sight>;
  fresh: Array<Sight>;
  /** Seconds of prowling left. */
  rest: number;
  /** Whom it is after. */
  target: string | null;
  /** Where it walks. */
  goal: Vec2;
  charge: Charge | null;
  /** The threat it has already made up its mind about. */
  judged: string | null;
  /** Seconds of sidestepping left. */
  dodging: number;
}

export interface BotPlayer {
  id: string;
  name: string;
  color: string;
}

/** `count` bots with names and palette colours not in `taken`. */
export function botPlayers(count: number, taken: ReadonlyArray<string>): Array<BotPlayer> {
  const names = NAMES.filter((n) => !taken.includes(n));
  const colors = PLAYER_COLORS.filter((c) => !taken.includes(c));
  return Array.from({ length: count }, (_, i) => ({
    id: `bot-${i + 1}`,
    name: names[i] ?? `Bot ${i + 1}`,
    color: colors[i] ?? NO_COLOR,
  }));
}

/**
 * Plays the wrestlers `ids` through the same input as people; call the result before each update.
 * Without `tempers` they are dealt out in turn from a random start.
 */
export function createBots(
  match: SumoMatch,
  ids: ReadonlyArray<string>,
  random: () => number = Math.random,
  tempers?: ReadonlyArray<Temper>,
): (dt: number) => void {
  const between = ([from, to]: Range) => from + random() * (to - from);
  const either = (size: number) => (random() * 2 - 1) * size;
  const first = Math.floor(random() * TEMPERS.length);
  const bots = ids.map((id, i): Bot => {
    const temper = tempers ? tempers[i % tempers.length] : TEMPERS[(first + i) % TEMPERS.length];
    return {
      me: match.wrestlers.find((w) => w.id === id)!,
      temper,
      look: 0,
      seen: [],
      fresh: [],
      rest: 0,
      target: null,
      goal: CENTRE,
      charge: null,
      judged: null,
      dodging: 0,
    };
  });

  const isBot = (id: string) => ids.includes(id);

  /** Whether bots still go easy on someone: a person who joins in, before the first ring falls. */
  const spared = (s: Sight) => !isBot(s.id) && match.radius === RINGS[0] && !isStill(s);

  /** Radius of the floor that will still be there in a moment. */
  const floor = () => (match.cracking === null ? match.radius : RINGS[match.cracking + 1]);

  /** How far from the centre it goes by itself. */
  const safe = () => floor() - (match.cracking === null ? BOT.margin : BOT.clear);

  /** Seconds until the cracking ring falls. */
  const dropsIn = () =>
    match.cracking === null ? Infinity : SUMO.platform.drops[match.cracking] - match.time;

  /** Prowls to a new spot for a while. */
  const relax = (b: Bot): void => {
    const style = STYLES[b.temper];
    b.rest = between(style.rest);
    b.target = null;
    b.judged = null;
    const angle = random() * 2 * Math.PI;
    const distance = Math.sqrt(random()) * Math.min(style.roam, safe());
    b.goal = { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance };
  };

  /**
   * Allows for aiming a little off, which matters most when a drum is in the way, and for all of it
   * while a ring is cracking.
   */
  const aimAlong = (b: Bot, heading: number): Aim => {
    const off = match.cracking === null ? BOT.aim : STYLES[b.temper].miss;
    const rooms = [heading - off, heading, heading + off].map((h) =>
      roomAhead(b.me.pos, h, floor(), match.drums),
    );
    const least = floor() <= CORE ? BOT.lastStand : 0;
    return { heading, room: Math.max(least, Math.min(...rooms)) };
  };

  /**
   * Points a charge. Where there is no room for it, it ends toward the centre instead, but digging
   * in it faces the threat until just before.
   */
  const point = (b: Bot, charge: Charge, aim: Aim): void => {
    const care = match.cracking === null ? charge.care : Math.min(1, charge.care);
    const longest = safeHold(aim.room * care);
    if (charge.guard) {
      charge.feint = 0;
    }
    if (longest > (charge.guard ? charge.wish : 0)) {
      charge.heading = aim.heading;
      charge.hold = Math.min(charge.wish, longest);
      return;
    }
    const inward = aimAlong(b, angleTo(b.me.pos, CENTRE));
    charge.heading = inward.heading;
    if (charge.guard) {
      charge.hold = Math.max(0, Math.min(charge.wish, safeHold(inward.room * care)));
      charge.feint = angleDelta(inward.heading, aim.heading);
    } else {
      charge.hold = 0;
    }
  };

  const startCharge = (b: Bot, aim: Aim, guard: boolean): void => {
    const side = random() < 0.5 ? -1 : 1;
    b.charge = {
      heading: 0,
      hold: 0,
      wish: between(guard ? BOT.digIn : STYLES[b.temper].hold),
      care: between(BOT.care),
      error: either(guard ? BOT.aim : STYLES[b.temper].miss),
      feint: !guard && b.temper === "trickster" ? side * BOT.feint : 0,
      guard,
    };
    point(b, b.charge, aim);
    if (random() < BOT.carriedAway) {
      b.charge.wish = BOT.tooLong;
      b.charge.hold = BOT.tooLong;
    }
  };

  /** Picks someone near, but leaves anyone enough others are already after: one for anyone spared. */
  const chooseTarget = (b: Bot): string | null => {
    const style = STYLES[b.temper];
    const inPlay = bots.filter((o) => o.me.mode !== "out").length;
    const most = Math.max(1, Math.min(2, inPlay - 1));
    const hunters = (id: string) => bots.filter((o) => o !== b && o.target === id).length;
    const others = b.seen.filter((s) => s.mode !== "out");
    const free = others.filter((s) => hunters(s.id) < (spared(s) ? 1 : most) && s.spikes === 0);
    let best: string | null = null;
    let least = Infinity;
    for (const s of free.length > 0 ? free : others) {
      // The less floor behind him, the sooner he is off it. Someone just standing there is easy to
      // hit anywhere, so that waiting in the middle is no way to win.
      const behind = isStill(s) ? 0 : roomAhead(s.pos, angleTo(b.me.pos, s.pos), floor(), []);
      const cost =
        gap(b.me.pos, s.pos) +
        BOT.edge * behind +
        (spared(s) ? BOT.person : 0) +
        random() * style.whim;
      if (cost < least) {
        best = s.id;
        least = cost;
      }
    }
    return best;
  };

  /** Direction to roll in to hit the target: tricksters look for a drum to bounce off first. */
  const aimAt = (b: Bot, s: Sight): Aim | null => {
    const to = expected(b.me.pos, s);
    const bank = b.temper === "trickster" ? bankShot(b.me.pos, to, match.drums) : null;
    if (bank === null && !isClear(b.me.pos, to, match.drums)) {
      return null;
    }
    return aimAlong(b, bank ?? angleTo(b.me.pos, to));
  };

  /** Walks away from `s`, bending toward the side that leads back from the rim. */
  const evade = (b: Bot, s: Sight): void => {
    const away = angleTo(s.pos, b.me.pos);
    const inward = angleDelta(away, angleTo(b.me.pos, CENTRE));
    const edge = Math.hypot(b.me.pos.x, b.me.pos.y) / floor();
    b.goal = ahead(b.me.pos, away + Math.sign(inward || 1) * BOT.bend * edge, BOT.steps);
  };

  /** One look: decides what to do until the next. */
  const decide = (b: Bot): void => {
    const { me } = b;
    const style = STYLES[b.temper];
    const target = b.seen.find((s) => s.id === b.target && s.mode !== "out");

    if (me.mode === "charge" && b.charge) {
      const { charge } = b;
      const at = charge.guard ? b.seen.find((s) => s.id === b.judged) : target;
      const aim = !at ? null : charge.guard ? aimAlong(b, angleTo(me.pos, at.pos)) : aimAt(b, at);
      if (charge.wish !== BOT.tooLong) {
        point(b, charge, aim ?? aimAlong(b, charge.heading));
      }
      return;
    }

    if (Math.hypot(me.pos.x, me.pos.y) > safe()) {
      b.goal = CENTRE;
      b.target = null;
      return;
    }

    // Down, sliding or dizzy: nothing to decide until he can act on it.
    if (me.spikes === 0 && !canCharge(me)) {
      return;
    }

    const threat = findThreat(b);
    const spiked = b.seen.find(
      (s) => s.spikes > 0 && s.mode !== "out" && gap(me.pos, s.pos) < BOT.berth,
    );
    const rolling = threat?.mode === "roll" && threat.spikes === 0;
    if (!rolling && (spiked || (threat && threat.spikes > 0))) {
      evade(b, spiked ?? threat!);
      return;
    }
    if (!threat) {
      b.judged = null;
    } else if (threat.id !== b.judged) {
      b.judged = threat.id;
      const roll = random();
      if (roll < style.guard && canCharge(me)) {
        startCharge(b, aimAlong(b, angleTo(me.pos, threat.pos)), true);
        return;
      }
      if (roll < style.guard + style.dodge) {
        // To whichever side leads away from the rim.
        const away = angleTo(threat.pos, me.pos);
        const sides = [away + 1.4, away - 1.4].map((a) => ({
          x: me.pos.x + Math.cos(a) * 3,
          y: me.pos.y + Math.sin(a) * 3,
        }));
        b.goal =
          Math.hypot(sides[0].x, sides[0].y) < Math.hypot(sides[1].x, sides[1].y)
            ? sides[0]
            : sides[1];
        b.dodging = BOT.dodge;
      }
    }
    if (b.dodging > 0) {
      return;
    }
    if (spiked) {
      evade(b, spiked);
      return;
    }

    const treat = match.pickups
      .filter((p) => Math.hypot(p.pos.x, p.pos.y) < safe())
      .map((p) => ({ pos: p.pos, distance: gap(me.pos, p.pos) }))
      .filter((p) => p.distance < BOT.pickupSight)
      .sort((p, q) => p.distance - q.distance)[0];
    if (treat) {
      b.goal = treat.pos;
      return;
    }

    if (b.rest > 0 && me.spikes === 0) {
      return;
    }
    if (!target || target.spikes > 0) {
      b.target = chooseTarget(b);
      const last = b.seen.find((s) => s.id === b.target && s.spikes > 0);
      if (last) {
        evade(b, last);
      }
      return;
    }
    b.goal = target.pos;
    if (dropsIn() > BOT.hush && canCharge(me) && gap(me.pos, target.pos) < style.range) {
      const aim = aimAt(b, target);
      if (aim && safeHold(aim.room) > BOT.minHold) {
        startCharge(b, aim, false);
      }
    }
  };

  /** Holds the stick and Dash the way it decided, for one frame. */
  const act = (b: Bot): void => {
    const { me, charge } = b;
    if (charge && (me.mode === "charge" || (!me.dash && me.mode === "walk" && me.knocked === 0))) {
      const pretends = me.mode !== "charge" || me.modeTime < charge.hold - BOT.turn;
      const heading = charge.heading + charge.error + (pretends ? charge.feint : 0);
      match.input(me.id, { stick: { x: Math.cos(heading), y: Math.sin(heading) } });
      const faces = Math.abs(angleDelta(me.heading, heading)) < BOT.facing;
      const done = me.mode === "charge" && me.modeTime >= charge.hold && faces && !pretends;
      match.input(me.id, { button: "dash", down: !done });
      if (done) {
        b.charge = null;
        relax(b);
      }
      return;
    }
    if (charge) {
      // Knocked out of it, or dizzy.
      b.charge = null;
      relax(b);
    }
    match.input(me.id, { button: "dash", down: false });
    const helpless = me.mode !== "walk" || me.knocked > 0;
    const goal = helpless ? CENTRE : within(b.goal, safe());
    const near = gap(me.pos, goal) < 0.3;
    const heading = helpless
      ? angleTo(me.pos, goal)
      : wayRound(me.pos, angleTo(me.pos, goal), gap(me.pos, goal), match.drums);
    match.input(me.id, {
      stick: near ? { x: 0, y: 0 } : { x: Math.cos(heading), y: Math.sin(heading) },
    });
  };

  return (dt) => {
    if (match.phase !== "fight") {
      for (const b of bots) {
        match.input(b.me.id, { button: "dash", down: false });
        match.input(b.me.id, { stick: { x: 0, y: 0 } });
        if (match.phase === "countdown") {
          b.look = between(BOT.reaction);
          b.seen = [];
          b.fresh = [];
          b.charge = null;
          b.dodging = 0;
          relax(b);
          b.rest += BOT.peace;
        }
      }
      return;
    }
    for (const b of bots) {
      if (b.me.mode === "out") {
        b.target = null;
        continue;
      }
      b.rest = Math.max(0, b.rest - dt);
      b.dodging = Math.max(0, b.dodging - dt);
      b.look -= dt;
      if (b.look <= 0) {
        b.look += between(BOT.reaction);
        b.seen = b.fresh;
        b.fresh = match.wrestlers.filter((w) => w !== b.me).map(see);
        decide(b);
      }
      act(b);
    }
  };
}

function see(w: Wrestler): Sight {
  const { id, heading, mode, spikes } = w;
  return { id, pos: { ...w.pos }, vel: { ...w.vel }, heading, mode, spikes };
}

/** The longest hold whose roll stays within `room`. */
function safeHold(room: number): number {
  const { min, max } = SUMO.launch;
  const speed = Math.sqrt(SUMO.roll.endSpeed ** 2 + 2 * SUMO.roll.drag * Math.max(0, room));
  return ((speed - min) / (max - min)) * SUMO.charge.full;
}

/** Someone about to run into it, or walking at it with spikes. */
function findThreat(b: Bot): Sight | null {
  let threat: Sight | null = null;
  let nearest = BOT.threatSight;
  for (const s of b.seen) {
    const dx = b.me.pos.x - s.pos.x;
    const dy = b.me.pos.y - s.pos.y;
    const distance = Math.hypot(dx, dy);
    const moves =
      distance < STYLES[b.temper].wary || s.mode === "charge" || s.mode === "roll" || s.spikes > 0;
    const aimed = Math.abs(angleDelta(s.heading, Math.atan2(dy, dx))) < BOT.threatAngle;
    if (moves && aimed && distance < nearest) {
      threat = s;
      nearest = distance;
    }
  }
  return threat;
}

/** Where `s` will be when a roll from `from` gets there. */
function expected(from: Vec2, s: Sight): Vec2 {
  const time = BOT.lead * (gap(from, s.pos) / SUMO.launch.max + BOT.reaction[0]);
  return { x: s.pos.x + s.vel.x * time, y: s.pos.y + s.vel.y * time };
}

/** The point `distance` m from `from` toward `heading`. */
const ahead = (from: Vec2, heading: number, distance: number): Vec2 => ({
  x: from.x + Math.cos(heading) * distance,
  y: from.y + Math.sin(heading) * distance,
});

/** `p`, or the nearest point to it at most `limit` m from the centre. */
function within(p: Vec2, limit: number): Vec2 {
  const share = Math.min(1, Math.max(0, limit) / Math.max(1e-9, Math.hypot(p.x, p.y)));
  return { x: p.x * share, y: p.y * share };
}

const gap = (a: Vec2, b: Vec2): number => Math.hypot(b.x - a.x, b.y - a.y);

const angleTo = (from: Vec2, to: Vec2): number => Math.atan2(to.y - from.y, to.x - from.x);

/** Whether he is on his feet and hardly moving. */
const isStill = (s: Sight): boolean => s.mode === "walk" && Math.hypot(s.vel.x, s.vel.y) < 1;

interface Round {
  pos: Vec2;
  radius: number;
}

/** Where a roll from `from` toward `heading` first meets one of `drums`, and how it leaves it. */
function bounceAhead(
  from: Vec2,
  heading: number,
  drums: ReadonlyArray<Round>,
): { drum: Round; touch: Vec2; way: number; heading: number } | null {
  const ux = Math.cos(heading);
  const uy = Math.sin(heading);
  let first: ReturnType<typeof bounceAhead> = null;
  for (const drum of drums) {
    const dx = drum.pos.x - from.x;
    const dy = drum.pos.y - from.y;
    const reach = drum.radius + SUMO.radius;
    const along = dx * ux + dy * uy;
    const inside = reach ** 2 - (dx ** 2 + dy ** 2 - along ** 2);
    if (along <= 0 || inside <= 0) {
      continue;
    }
    const way = Math.max(0, along - Math.sqrt(inside));
    if (!first || way < first.way) {
      const touch = { x: from.x + ux * way, y: from.y + uy * way };
      const normal = angleTo(drum.pos, touch);
      first = { drum, touch, way, heading: 2 * normal + Math.PI - heading };
    }
  }
  return first;
}

/** How far a roll may go before it leaves a floor of radius `floor`, bouncing off a drum once. */
function roomAhead(
  from: Vec2,
  heading: number,
  floor: number,
  drums: ReadonlyArray<Round>,
): number {
  const bounce = bounceAhead(from, heading, drums);
  if (bounce) {
    // A roll's way grows with the square of its speed, so the way after a bounce counts for what it
    // would take at the speed before it.
    const after = roomAhead(bounce.touch, bounce.heading, floor, []);
    return bounce.way + (BOT.trust * after) / SUMO.drum.bounce ** 2;
  }
  const along = from.x * Math.cos(heading) + from.y * Math.sin(heading);
  const inside = floor ** 2 - from.x ** 2 - from.y ** 2;
  return Math.sqrt(Math.max(0, along ** 2 + inside)) - along;
}

/** m between a point and the line from `from` to `to`. */
function offLine(p: Vec2, from: Vec2, to: Vec2): number {
  const length = gap(from, to) || 1;
  const dx = (to.x - from.x) / length;
  const dy = (to.y - from.y) / length;
  const along = (p.x - from.x) * dx + (p.y - from.y) * dy;
  const t = Math.max(0, Math.min(length, along));
  return Math.hypot(p.x - from.x - dx * t, p.y - from.y - dy * t);
}

/** Whether a wrestler can roll from one point to the other without hitting a drum. */
function isClear(from: Vec2, to: Vec2, drums: ReadonlyArray<Round>): boolean {
  return drums.every((d) => offLine(d.pos, from, to) > d.radius + SUMO.radius);
}

/** Bends `heading` round a drum in the way. */
function wayRound(
  pos: Vec2,
  heading: number,
  distance: number,
  drums: ReadonlyArray<Round>,
): number {
  for (const d of drums) {
    const to = gap(pos, d.pos);
    const off = angleDelta(heading, angleTo(pos, d.pos));
    const touch = d.radius + SUMO.radius;
    const wide = Math.asin(Math.min(1, (touch + 0.1) / to));
    if (to < touch + BOT.bypass && to < distance + d.radius && Math.abs(off) < wide) {
      return heading + off + (off > 0 ? -wide : wide);
    }
  }
  return heading;
}

/** Headings it tries per drum, the longest way it takes, and how far off the target may be, m. */
const BANK = { tries: 24, reach: 11, miss: 0.6 };

/** Direction of the shortest way from `from` that bounces off a drum into `to`, or null. */
function bankShot(from: Vec2, to: Vec2, drums: ReadonlyArray<Round>): number | null {
  let best: number | null = null;
  let shortest = BANK.reach;
  for (const drum of drums) {
    const middle = angleTo(from, drum.pos);
    const wide = Math.asin(Math.min(1, (drum.radius + SUMO.radius) / gap(from, drum.pos)));
    for (let i = 0; i < BANK.tries; i++) {
      const heading = middle + wide * ((2 * i + 1) / BANK.tries - 1);
      const bounce = bounceAhead(from, heading, drums);
      if (bounce?.drum !== drum) {
        continue;
      }
      const { touch, way } = bounce;
      const on = gap(touch, to);
      const end = {
        x: touch.x + Math.cos(bounce.heading) * on,
        y: touch.y + Math.sin(bounce.heading) * on,
      };
      const others = drums.filter((o) => o !== drum);
      if (way + on < shortest && gap(end, to) < BANK.miss && isClear(touch, to, others)) {
        best = heading;
        shortest = way + on;
      }
    }
  }
  return best;
}
