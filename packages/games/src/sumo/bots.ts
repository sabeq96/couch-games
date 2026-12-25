import { NO_COLOR, PLAYER_COLORS } from "../colors.ts";
import type { SumoMatch } from "./match.ts";
import { ANCHOVY } from "./tins.ts";
import { RADIUS, keepOff, sliceGap, toSlice } from "./floor.ts";
import { angleTo, bankShot, gap, isClear, offLine, roomAhead, wayRound } from "./botSteering.ts";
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
/** Where they go to be safe while the middle is the corner of the slice. */
const AWAY: Vec2 = { x: -5, y: 0 };

type Range = readonly [number, number];

const BOT = {
  /** Seconds between looks; it acts on what it saw one look ago. */
  reaction: [0.34, 0.47] as Range,
  /** rad it expects to aim off, either way; attacks go wider, see `miss`. */
  aim: 0.16,
  /** Share of the target's movement it allows for. */
  lead: 0.7,
  /** m it keeps from the edge of the floor, and from the gap. */
  margin: 0.8,
  /** The same while the slice is cracking, so that a push does not put it back there. */
  clear: 2.6,
  /** s before the slice goes in which it starts no attack: it is busy getting to safety. */
  hush: 2,
  /** Share of the room to the edge it lets a roll use; above 1 a miss rolls off. */
  care: [1, 2.2] as Range,
  /** Chance to get carried away and hold Dash too long, and how long it then holds, s. */
  carriedAway: 0.09,
  tooLong: SUMO.charge.dizzyAfter + 0.2,
  /** How much a metre of floor behind a target counts against a metre of distance to him. */
  edge: 1,
  /** s for which a person counts `person` m further off than a bot, unless he just stands there. */
  easy: 30,
  person: 6,
  /** s more of prowling at the start of a round, so that everyone can find himself. */
  peace: 2,
  /** m from which it notices a threat. */
  threatSight: 7,
  /** rad off its own direction within which a roll or charge counts as a threat. */
  threatAngle: 0.45,
  /**
   * s before a roll lands at which it decides whether to guard and turns to face it, at which it
   * puts up its guard, and how long it then holds.
   */
  faceAt: 0.6,
  guardAt: 0.22,
  guardHold: 0.4,
  /** Chances per look to slap a charge within reach, and to go for a stunned one. */
  slap: 0.25,
  grab: 0.2,
  /** m from which it goes for a stunned one. */
  grabSight: 11,
  /** s it sidesteps for. */
  dodge: 0.5,
  /** s: it does not attack where there is room for less. */
  minHold: SUMO.slap.tap + 0.05,
  /** rad off within which it lets go. */
  facing: 0.08,
  /** Seconds before it lets go that it turns from where it pretended to aim. */
  turn: 0.45,
  /** rad off that a trickster pretends to aim. */
  feint: 0.7,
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
  /** Chances to guard a roll that is about to land, and to sidestep a threat seen coming. */
  guard: number;
  dodge: number;
  /** Chance to go for a lid or tin rather than a wrestler. */
  strike: number;
  /** m from the centre it prowls. */
  roam: number;
  /** How far from the best target it may stray, m. */
  whim: number;
}

const STYLES: Record<Temper, Style> = {
  bully: {
    rest: [1.7, 2.5],
    hold: [0.4, 0.7],
    range: 7,
    miss: 0.9,
    wary: 0,
    guard: 0.1,
    dodge: 0.25,
    strike: 0.2,
    roam: 6,
    whim: 1,
  },
  turtle: {
    rest: [3.4, 5],
    hold: [0.35, 0.5],
    range: 5,
    miss: 1.1,
    wary: 3,
    guard: 0.55,
    dodge: 0.1,
    strike: 0.15,
    roam: 2.5,
    whim: 4,
  },
  trickster: {
    rest: [1.4, 2.3],
    hold: [0.5, 0.7],
    range: 7,
    miss: 0.16,
    wary: 0,
    guard: 0.1,
    dodge: 0.5,
    strike: 0.5,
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
}

/** A way to roll, and how far that may go before the edge, m. */
interface Aim {
  heading: number;
  room: number;
}

/**
 * A charge under way: at a wrestler to push them, at a stunned one to grab them, at a lid or
 * tin, or held for a moment as a guard.
 */
interface Charge {
  kind: "hunt" | "grab" | "strike" | "guard";
  heading: number;
  /** s it holds Dash: `wish`, or less where there is no room for that. */
  hold: number;
  wish: number;
  /** Share of the room it dares to use. */
  care: number;
  /** rad off: always, and until just before it lets go. */
  error: number;
  feint: number;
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
  /** The roll it has already decided whether to guard, and whether it will. */
  braced: string | null;
  bracing: boolean;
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
      braced: null,
      bracing: false,
    };
  });

  const isBot = (id: string) => ids.includes(id);

  /** Whether bots still go easy on someone: a person who joins in, at the start. */
  const spared = (s: Sight) => !isBot(s.id) && match.time < BOT.easy && !isStill(s);

  /** Whether the slice is gone, or as good as. */
  const gone = () => match.sliced || match.cracking;

  /** m it keeps from the edges by itself. */
  const keep = () => (match.cracking ? BOT.clear : BOT.margin);

  /** Where it heads to be safe. */
  const home = () => (gone() ? AWAY : CENTRE);

  /** `p`, or the nearest spot to it that it dares to go to by itself. */
  const within = (p: Vec2): Vec2 => {
    const share = Math.min(1, (RADIUS - keep()) / Math.max(1e-9, Math.hypot(p.x, p.y)));
    const inside = { x: p.x * share, y: p.y * share };
    return gone() ? keepOff(inside, keep()) : inside;
  };

  /** Seconds until the slice goes. */
  const dropsIn = () => (match.cracking ? SUMO.platform.dropAt - match.time : Infinity);

  /** Whether it can roll `distance` m that way without going over the gap. */
  const noGap = (from: Vec2, heading: number, distance: number) =>
    !gone() || toSlice(from, heading) > distance;

  /** Prowls to a new spot for a while. */
  const relax = (b: Bot): void => {
    const style = STYLES[b.temper];
    b.rest = between(style.rest);
    b.target = null;
    b.judged = null;
    const angle = random() * 2 * Math.PI;
    const distance = Math.sqrt(random()) * Math.min(style.roam, RADIUS - keep());
    b.goal = within({ x: Math.cos(angle) * distance, y: Math.sin(angle) * distance });
  };

  /**
   * Allows for aiming a little off, which matters most when a mushroom is in the way, and for all of it
   * while the slice is cracking.
   */
  const aimAlong = (b: Bot, heading: number): Aim => {
    const off = match.cracking ? STYLES[b.temper].miss : BOT.aim;
    const rooms = [heading - off, heading, heading + off].map((h) =>
      roomAhead(b.me.pos, h, gone(), match.mushrooms),
    );
    return { heading, room: Math.min(...rooms) };
  };

  /**
   * Points a charge. Where there is no room for it, it ends toward the centre instead, but digging
   * in it faces the threat until just before.
   */
  const point = (b: Bot, charge: Charge, aim: Aim): void => {
    const care = match.cracking ? Math.min(1, charge.care) : charge.care;
    const longest = safeHold(aim.room * care);
    if (longest > 0) {
      charge.heading = aim.heading;
      charge.hold = Math.min(charge.wish, longest);
      return;
    }
    const inward = aimAlong(b, angleTo(b.me.pos, home()));
    charge.heading = inward.heading;
    charge.hold = 0;
  };

  /** A charge with one purpose, held just so long. */
  const lunge = (b: Bot, kind: Charge["kind"], heading: number, hold: number): void => {
    const error = kind === "guard" ? 0 : either(BOT.aim);
    b.charge = { kind, heading, hold, wish: hold, care: 1, error, feint: 0 };
  };

  /** The hold for a roll that gets `distance` m, and a little further. */
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- it belongs with the moves below
  const holdFor = (distance: number): number =>
    Math.max(BOT.minHold, Math.min(SUMO.charge.full, safeHold(distance + 1.5)));

  /** A lid or a tin it can roll into from where it stands. */
  const strike = (b: Bot): boolean => {
    const { pos } = b.me;
    const things = [
      ...(match.lid.pos ? [{ at: match.lid.pos, stops: true }] : []),
      ...match.tins.tins.map((x) => ({ at: x.pos, stops: false })),
    ];
    for (const { at, stops } of things) {
      const distance = gap(pos, at);
      const heading = angleTo(pos, at);
      // Through a tin it rolls on, so there has to be floor behind it.
      const room = stops || roomAhead(pos, heading, gone(), match.mushrooms) > distance + 1.5;
      const near = distance < STYLES[b.temper].range + 2 && noGap(pos, heading, distance);
      if (near && room && isClear(pos, at, match.mushrooms)) {
        lunge(b, "strike", heading, holdFor(distance));
        return true;
      }
    }
    return false;
  };

  /** Out of the way of an anchovy that is coming for it. */
  const fleeAnchovies = (b: Bot): void => {
    const { pos } = b.me;
    for (const anchovy of match.tins.anchovies) {
      const dx = pos.x - anchovy.pos.x;
      const dy = pos.y - anchovy.pos.y;
      const along = (dx * anchovy.vel.x + dy * anchovy.vel.y) / ANCHOVY.speed;
      const across = (anchovy.vel.x * dy - anchovy.vel.y * dx) / ANCHOVY.speed;
      if (
        anchovy.by !== b.me.id &&
        along > 0 &&
        Math.abs(across) < ANCHOVY.radius + SUMO.radius + 0.3
      ) {
        // Further off the line, on the side it is already on.
        const side = (across < 0 ? -3 : 3) / Math.hypot(anchovy.vel.x, anchovy.vel.y);
        b.goal = { x: pos.x - anchovy.vel.y * side, y: pos.y + anchovy.vel.x * side };
        b.dodging = BOT.dodge;
      }
    }
  };

  /** Taps A at whoever is charging within reach; true if it saw one, facing them or not yet. */
  const slap = (b: Bot): boolean => {
    const { me } = b;
    const reach = 2 * SUMO.radius + SUMO.slap.reach - 0.2;
    const open = b.seen.find((s) => s.mode === "charge" && gap(me.pos, s.pos) < reach);
    if (!open) {
      return false;
    }
    if (Math.abs(angleDelta(me.heading, angleTo(me.pos, open.pos))) < SUMO.slap.angle * 0.8) {
      match.input(me.id, { button: "a", down: true });
      match.input(me.id, { button: "a", down: false });
    } else {
      b.goal = open.pos;
    }
    return true;
  };

  /**
   * Puts up the guard, or not, just before a roll lands; true while it is busy turning to face one.
   */
  const brace = (b: Bot): boolean => {
    const { me } = b;
    let left = BOT.faceAt;
    let coming: Wrestler | null = null;
    for (const w of match.wrestlers) {
      if (w === me || w.mode !== "roll") {
        continue;
      }
      const speed = Math.hypot(w.vel.x, w.vel.y);
      const soon = (gap(me.pos, w.pos) - 2 * SUMO.radius) / speed;
      const end = { x: w.pos.x + w.vel.x, y: w.pos.y + w.vel.y };
      const nearer = gap(me.pos, end) < gap(me.pos, w.pos) + speed;
      if (soon < left && nearer && offLine(me.pos, w.pos, end) < 2 * SUMO.radius) {
        left = soon;
        coming = w;
      }
    }
    if (!coming || !canCharge(me)) {
      b.braced = coming ? b.braced : null;
      b.bracing = false;
      return false;
    }
    if (coming.id !== b.braced) {
      b.braced = coming.id;
      b.bracing = random() < STYLES[b.temper].guard;
    }
    if (!b.bracing) {
      return false;
    }
    const heading = angleTo(me.pos, coming.pos);
    if (left < BOT.guardAt) {
      b.bracing = false;
      lunge(b, "guard", heading, BOT.guardHold);
      return false;
    }
    match.input(me.id, { button: "a", down: false });
    match.input(me.id, { stick: { x: Math.cos(heading), y: Math.sin(heading) } });
    return true;
  };

  const startCharge = (b: Bot, aim: Aim): void => {
    const side = random() < 0.5 ? -1 : 1;
    b.charge = {
      kind: "hunt",
      heading: 0,
      hold: 0,
      wish: between(STYLES[b.temper].hold),
      care: between(BOT.care),
      error: either(STYLES[b.temper].miss),
      feint: b.temper === "trickster" ? side * BOT.feint : 0,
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
    const free = others.filter((s) => hunters(s.id) < (spared(s) ? 1 : most));
    let best: string | null = null;
    let least = Infinity;
    for (const s of free.length > 0 ? free : others) {
      // The less floor behind him, the sooner he is off it. Someone just standing there is easy to
      // hit anywhere, so that waiting in the middle is no way to win.
      const behind = isStill(s) ? 0 : roomAhead(s.pos, angleTo(b.me.pos, s.pos), gone(), []);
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

  /** Direction to roll in to hit the target: tricksters look for a mushroom to bounce off first. */
  const aimAt = (b: Bot, s: Sight): Aim | null => {
    const to = expected(b.me.pos, s);
    const bank = b.temper === "trickster" ? bankShot(b.me.pos, to, match.mushrooms) : null;
    if (bank === null && !isClear(b.me.pos, to, match.mushrooms)) {
      return null;
    }
    return aimAlong(b, bank ?? angleTo(b.me.pos, to));
  };

  /** One look: decides what to do until the next. */
  const decide = (b: Bot): void => {
    const { me } = b;
    const style = STYLES[b.temper];
    const target = b.seen.find((s) => s.id === b.target && s.mode !== "out");

    if (me.mode === "charge" && b.charge) {
      const { charge } = b;
      if (charge.kind === "hunt" && charge.wish !== BOT.tooLong) {
        const aim = target ? aimAt(b, target) : null;
        point(b, charge, aim ?? aimAlong(b, charge.heading));
      } else if (charge.kind === "grab" && target) {
        charge.heading = angleTo(me.pos, target.pos);
      }
      return;
    }

    const nearGap = gone() && sliceGap(me.pos) < keep();
    if (Math.hypot(me.pos.x, me.pos.y) > RADIUS - keep() || nearGap) {
      b.goal = home();
      b.target = null;
      return;
    }

    // Down, sliding or stunned: nothing to decide until he can act on it.
    if (!canCharge(me)) {
      return;
    }

    const prey = b.seen.find((s) => s.mode === "stunned");
    if (prey && random() < BOT.grab) {
      b.target = prey.id;
      const distance = gap(me.pos, prey.pos);
      const heading = angleTo(me.pos, prey.pos);
      const near = distance < BOT.grabSight && noGap(me.pos, heading, distance);
      if (near && isClear(me.pos, prey.pos, match.mushrooms)) {
        lunge(b, "grab", heading, holdFor(distance));
      } else {
        b.goal = prey.pos;
      }
      return;
    }
    fleeAnchovies(b);

    const threat = findThreat(b);
    if (!threat) {
      b.judged = null;
    } else if (threat.id !== b.judged) {
      b.judged = threat.id;
      if (random() < style.dodge) {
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
    if ((random() < BOT.slap && slap(b)) || b.dodging > 0) {
      return;
    }
    if (b.rest > 0) {
      return;
    }
    if (!target) {
      if (random() < style.strike && strike(b)) {
        return;
      }
      b.target = chooseTarget(b);
      return;
    }
    b.goal = target.pos;
    if (dropsIn() > BOT.hush && canCharge(me) && gap(me.pos, target.pos) < style.range) {
      const aim = aimAt(b, target);
      if (aim && safeHold(aim.room) > BOT.minHold) {
        startCharge(b, aim);
      }
    }
  };

  /** Where to get to while the platform is tipped, unless it is high enough up already. */
  const climb = (pos: Vec2): Vec2 | null => {
    const { tilt } = match.lid;
    if (!tilt) {
      return null;
    }
    const x = Math.cos(tilt.dir);
    const y = Math.sin(tilt.dir);
    const high = 0.5 * RADIUS;
    return pos.x * x + pos.y * y > -0.8 * high ? { x: -x * high, y: -y * high } : null;
  };

  /** Holds the stick and Dash the way it decided, for one frame. */
  const act = (b: Bot): void => {
    const { me } = b;
    // Swinging someone round: let them fly at the nearest edge, or over the gap.
    if (me.mode === "grab") {
      const far = Math.hypot(me.pos.x, me.pos.y);
      const out =
        gone() && sliceGap(me.pos) < RADIUS - far
          ? angleTo(me.pos, { x: far + 1, y: 0 })
          : Math.atan2(me.pos.y, me.pos.x);
      match.input(me.id, { button: "a", down: false });
      match.input(me.id, { stick: { x: Math.cos(out), y: Math.sin(out) } });
      return;
    }
    if (brace(b)) {
      return;
    }
    const { charge } = b;
    if (charge && (me.mode === "charge" || (!me.dash && me.mode === "walk" && me.knocked === 0))) {
      const pretends = me.mode !== "charge" || me.modeTime < charge.hold - BOT.turn;
      const heading = charge.heading + charge.error + (pretends ? charge.feint : 0);
      match.input(me.id, { stick: { x: Math.cos(heading), y: Math.sin(heading) } });
      const faces = Math.abs(angleDelta(me.heading, heading)) < BOT.facing;
      const done = me.mode === "charge" && me.modeTime >= charge.hold && faces && !pretends;
      match.input(me.id, { button: "a", down: !done });
      if (done) {
        b.charge = null;
        relax(b);
      }
      return;
    }
    if (charge) {
      // Knocked out of it, or stunned.
      b.charge = null;
      relax(b);
    }
    match.input(me.id, { button: "a", down: false });
    const helpless = me.mode !== "walk" || me.knocked > 0;
    const uphill = climb(me.pos);
    const goal = helpless && !uphill ? home() : within(uphill ?? b.goal);
    const near = gap(me.pos, goal) < 0.3;
    const heading =
      helpless || uphill
        ? angleTo(me.pos, goal)
        : wayRound(me.pos, angleTo(me.pos, goal), gap(me.pos, goal), match.mushrooms);
    match.input(me.id, {
      stick: near ? { x: 0, y: 0 } : { x: Math.cos(heading), y: Math.sin(heading) },
    });
  };

  return (dt) => {
    if (match.phase !== "fight") {
      for (const b of bots) {
        match.input(b.me.id, { button: "a", down: false });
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
  const { id, heading, mode } = w;
  return { id, pos: { ...w.pos }, vel: { ...w.vel }, heading, mode };
}

/** The longest hold whose roll stays within `room`. */
function safeHold(room: number): number {
  const { min, max } = SUMO.launch;
  const speed = Math.sqrt(SUMO.roll.endSpeed ** 2 + 2 * SUMO.roll.drag * Math.max(0, room));
  return ((speed - min) / (max - min)) * SUMO.charge.full;
}

/** Someone about to run into it. */
function findThreat(b: Bot): Sight | null {
  let threat: Sight | null = null;
  let nearest = BOT.threatSight;
  for (const s of b.seen) {
    const dx = b.me.pos.x - s.pos.x;
    const dy = b.me.pos.y - s.pos.y;
    const distance = Math.hypot(dx, dy);
    const moves = distance < STYLES[b.temper].wary || s.mode === "charge" || s.mode === "roll";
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

/** Whether he is on his feet and hardly moving. */
const isStill = (s: Sight): boolean => s.mode === "walk" && Math.hypot(s.vel.x, s.vel.y) < 1;
