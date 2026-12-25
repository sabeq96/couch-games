// For tests only: people with a phone in their hands, playing a match for the first time.
import { botPlayers, createBots } from "./bots.ts";
import { angleTo, gap, isClear, roomAhead, wayRound } from "./botSteering.ts";
import { RADIUS, sliceGap } from "./floor.ts";
import { SumoMatch } from "./match.ts";
import type { SumoEvent } from "./match.ts";
import { angleDelta } from "./sumo.ts";
import type { Mode, Vec2 } from "./sumo.ts";

/** How good someone is with their thumbs. `sd` = one standard deviation of a bell curve. */
export interface Skill {
  /** s until they have taken in what the TV shows, and s from the phone to the match. */
  see: number;
  lag: number;
  /** sd of when they press and let go, s. */
  timing: number;
  /** sd of where the stick points, rad. */
  aim: number;
  /** How long a tap keeps the button down, and its sd, s. */
  tap: number;
  tapSd: number;
}

const DEGREE = Math.PI / 180;

export const CASUAL: Skill = {
  see: 0.25,
  lag: 0.06,
  timing: 0.12,
  aim: 15 * DEGREE,
  tap: 0.15,
  tapSd: 0.06,
};
export const CLUMSY: Skill = {
  see: 0.35,
  lag: 0.06,
  timing: 0.18,
  aim: 25 * DEGREE,
  tap: 0.18,
  tapSd: 0.08,
};
export const HANDY: Skill = {
  see: 0.2,
  lag: 0.04,
  timing: 0.07,
  aim: 8 * DEGREE,
  tap: 0.11,
  tapSd: 0.03,
};

/** What someone presses A for: a roll at a wrestler, a stunned one or a lid or tin; a tap; a guard. */
export type Want = "hit" | "grab" | "thing" | "slap" | "guard";

/** One press of A and what came of it. */
export interface Try {
  by: string;
  want: Want;
  /** Whom they mean, if anyone. */
  at: string | null;
  /** Somebody else got hold of him first. */
  taken: boolean;
  /** What the game took it for; null if it came to nothing. */
  did: "roll" | "slap" | null;
  /** Someone stood open in front as the roll went, within 45° and 9 m. */
  open: boolean;
  /** A roll or slap hit someone, a roll grabbed, struck a lid or tin, or a guard held. */
  hit: boolean;
  grab: boolean;
  thing: boolean;
  blocked: boolean;
  /** Someone's guard stopped the roll; a hit got through the guard. */
  stopped: boolean;
  beaten: boolean;
}

// What they do and how often. The same for every skill, and nothing in it comes from the config: they
// have not read it.
const HABIT = {
  /** s between looks at what to do next. */
  think: [0.25, 0.45],
  /** s they hold A for a roll, and how often they wait that much longer for a better moment. */
  hold: [0.4, 1.1],
  wait: 0.3,
  waits: [0.2, 0.9],
  /** s they hold A for a guard. */
  brace: 0.8,
  /** s between attacks. */
  rest: [0.5, 1.8],
  /** m from which they attack, go for a stunned one and go for a lid or tin. */
  range: 7,
  grabRange: 9,
  thingRange: 7,
  /** m from the centres of two wrestlers at which they think a slap reaches. */
  slapRange: 3.9,
  /** How often they notice the edge behind whom they aim at, and how much floor they then want, m. */
  careful: 0.7,
  floor: 7,
  /** Chances to act on what they see: a charge in reach, someone in reach, a roll coming, a charge. */
  slap: 0.8,
  shove: 0.15,
  guard: 0.6,
  expect: 0.25,
  thing: 0.15,
};

interface Seen {
  id: string;
  pos: Vec2;
  vel: Vec2;
  heading: number;
  mode: Mode;
}

interface Look {
  at: number;
  all: Array<Seen>;
  things: Array<Vec2>;
  tilt: number | null;
}

interface Press {
  try: Try;
  down: number;
  up: number;
  isDown: boolean;
  /** Whom or what it is aimed at. */
  target: string | null;
  at: Vec2;
}

interface Person {
  id: string;
  think: number;
  rest: number;
  press: Press | null;
  target: string | null;
  /** The roll or charge they have already made up their mind about. */
  judged: string | null;
}

/** Whether `s` heads for `me`, as far as they can tell. */
const comes = (s: Seen, me: Seen, heading: number) =>
  Math.abs(angleDelta(heading, angleTo(s.pos, me.pos))) < 0.5;

/** Plays `ids` as people do, all through `match.input`; call `drive` before each update. */
export function createPeople(
  match: SumoMatch,
  ids: ReadonlyArray<string>,
  random: () => number,
  skill: Skill = CASUAL,
) {
  const tries: Array<Try> = [];
  const looks: Array<Look> = [];
  let sent: Array<{ at: number; id: string; data: unknown; of?: Try }> = [];
  /** The press whose roll, slap or guard is under way, and since when. */
  const open = new Map<string, { of: Try; since: number }>();
  let now = 0;

  const between = ([from, to]: ReadonlyArray<number>) => from + random() * (to - from);
  const bell = (sd: number) =>
    sd * Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

  const people = ids.map((id): Person => ({
    id,
    think: 0,
    rest: 1,
    press: null,
    target: null,
    judged: null,
  }));

  const send = (id: string, data: unknown, of?: Try) =>
    sent.push({ at: now + skill.lag, id, data, of });

  const look = (): Look => ({
    at: now,
    all: match.wrestlers.map(({ id, pos, vel, heading, mode }) => ({
      id,
      pos: { ...pos },
      vel: { ...vel },
      heading,
      mode,
    })),
    things: [match.lid.pos, ...match.tins.tins.map((t) => t.pos)].flatMap((p) =>
      p ? [{ ...p }] : [],
    ),
    tilt: match.lid.tilt?.dir ?? null,
  });

  const point = (p: Person, heading: number) => {
    const off = heading + bell(skill.aim);
    send(p.id, { stick: { x: Math.cos(off), y: Math.sin(off) } });
  };

  const press = (p: Person, want: Want, held: number, to: Seen | null, at: Vec2) => {
    const down = now + Math.max(0, bell(skill.timing));
    const made: Try = {
      by: p.id,
      want,
      at: to?.id ?? null,
      taken: false,
      did: null,
      open: false,
      hit: false,
      grab: false,
      thing: false,
      blocked: false,
      stopped: false,
      beaten: false,
    };
    tries.push(made);
    if (want === "guard") {
      open.set(p.id, { of: made, since: now });
    }
    p.press = { try: made, down, up: down + held, isDown: false, target: to?.id ?? null, at };
  };

  /** A hold meant to last `s`. */
  const hold = (s: number) => Math.max(0.05, s + bell(skill.timing));
  const tap = () => Math.max(0.04, skill.tap + bell(skill.tapSd));

  const decide = (p: Person, seen: Look): void => {
    const me = seen.all.find((s) => s.id === p.id)!;
    if (p.press) {
      const target = seen.all.find((s) => s.id === p.press!.target);
      point(p, angleTo(me.pos, target ? target.pos : p.press.at));
      return;
    }
    if (me.mode === "grab") {
      // At the nearest edge.
      const out = RADIUS - Math.hypot(me.pos.x, me.pos.y);
      const cut = match.sliced && sliceGap(me.pos) < out;
      point(p, cut ? 0 : Math.atan2(me.pos.y, me.pos.x));
      return;
    }
    // They know it when their own wrestler cannot do anything now.
    if (["out", "held", "thrown", "stunned", "roll"].includes(me.mode)) {
      return;
    }
    const others = seen.all.filter((s) => s.id !== p.id && s.mode !== "out");
    const near = [...others].sort((a, b) => gap(a.pos, me.pos) - gap(b.pos, me.pos));

    if (seen.tilt !== null && random() < 0.8) {
      point(p, seen.tilt + Math.PI);
      return;
    }
    if ((match.cracking || match.sliced) && sliceGap(me.pos) < 1.5) {
      point(p, Math.PI);
      return;
    }

    const roller = near.find(
      (s) =>
        s.mode === "roll" && gap(s.pos, me.pos) < 9 && comes(s, me, Math.atan2(s.vel.y, s.vel.x)),
    );
    const digging = near.find(
      (s) => s.mode === "charge" && gap(s.pos, me.pos) < HABIT.range && comes(s, me, s.heading),
    );
    const threat = roller ?? digging;
    if (!threat) {
      p.judged = null;
    } else if (p.judged !== threat.id + threat.mode) {
      p.judged = threat.id + threat.mode;
      if (random() < (roller ? HABIT.guard : HABIT.expect)) {
        point(p, angleTo(me.pos, threat.pos));
        press(p, "guard", hold(HABIT.brace), threat, threat.pos);
        return;
      }
    }

    const inReach = near.filter((s) => gap(s.pos, me.pos) < HABIT.slapRange);
    const open = inReach.find((s) => s.mode === "charge");
    const shoved = inReach.find((s) => s.mode === "walk");
    const slapped =
      open && random() < HABIT.slap ? open : shoved && random() < HABIT.shove ? shoved : null;
    if (slapped) {
      point(p, angleTo(me.pos, slapped.pos));
      press(p, "slap", tap(), slapped, slapped.pos);
      return;
    }

    const prey = near.find((s) => s.mode === "stunned");
    if (prey && gap(prey.pos, me.pos) < HABIT.grabRange) {
      point(p, angleTo(me.pos, prey.pos));
      press(p, "grab", hold(0.3 + 0.05 * gap(prey.pos, me.pos)), prey, prey.pos);
      return;
    }
    const thing = seen.things.find((t) => gap(t, me.pos) < HABIT.thingRange);
    if (thing && random() < HABIT.thing) {
      point(p, angleTo(me.pos, thing));
      press(p, "thing", hold(0.6), null, thing);
      return;
    }

    if (!others.some((s) => s.id === p.target) || random() < 0.1) {
      p.target = near.length > 0 ? near[random() < 0.6 ? 0 : near.length - 1].id : null;
    }
    const target = others.find((s) => s.id === p.target);
    if (!target) {
      send(p.id, { stick: { x: 0, y: 0 } });
      return;
    }
    const way = angleTo(me.pos, target.pos);
    const clear = isClear(me.pos, target.pos, match.mushrooms);
    if (p.rest <= 0 && gap(me.pos, target.pos) < HABIT.range && clear) {
      if (roomAhead(me.pos, way, match.sliced, []) < HABIT.floor && random() < HABIT.careful) {
        point(p, Math.atan2(-me.pos.y, -me.pos.x));
        return;
      }
      point(p, way);
      const longer = random() < HABIT.wait ? between(HABIT.waits) : 0;
      press(p, "hit", hold(between(HABIT.hold) + longer), target, target.pos);
      p.rest = between(HABIT.rest);
      return;
    }
    point(p, wayRound(me.pos, way, gap(me.pos, target.pos), match.mushrooms));
  };

  const drive = (dt: number): void => {
    now += dt;
    looks.push(look());
    while (looks.length > 1 && looks[1].at <= now - skill.see) {
      looks.shift();
    }
    if (match.phase === "fight") {
      for (const p of people) {
        p.rest -= dt;
        p.think -= dt;
        if (p.think <= 0) {
          p.think += between(HABIT.think);
          decide(p, looks[0]);
        }
        const { press: pressed } = p;
        if (pressed && !pressed.isDown && now >= pressed.down) {
          pressed.isDown = true;
          send(p.id, { button: "a", down: true });
        }
        if (pressed && now >= pressed.up) {
          send(p.id, { button: "a", down: false }, pressed.try);
          p.press = null;
          // Then they look what came of it.
          p.think = Math.max(p.think, skill.see + skill.lag);
        }
      }
    }
    for (const { id, data, of } of sent.filter((s) => s.at <= now)) {
      match.input(id, data);
      if (of && of.want !== "guard") {
        open.set(id, { of, since: now });
      }
    }
    sent = sent.filter((s) => s.at > now);
  };

  const inFront = (id: string): boolean => {
    const w = match.wrestlers.find((x) => x.id === id)!;
    return match.wrestlers.some(
      (o) =>
        o !== w &&
        !["out", "held", "thrown"].includes(o.mode) &&
        gap(w.pos, o.pos) < 9 &&
        Math.abs(angleDelta(w.heading, angleTo(w.pos, o.pos))) < 45 * DEGREE &&
        isClear(w.pos, o.pos, match.mushrooms),
    );
  };

  /** The press of `id` that is under way: a guard, or anything else. */
  const under = (id: string, guard: boolean) => {
    const found = open.get(id)?.of;
    return found && (found.want === "guard") === guard ? found : undefined;
  };

  /** Notes what came of the presses; call it with the events of each update. */
  const note = (events: ReadonlyArray<SumoEvent>): void => {
    for (const e of events) {
      if (e.type === "launch" || e.type === "slap") {
        const made = under(e.id, false);
        if (made && !made.did) {
          made.did = e.type === "launch" ? "roll" : "slap";
          made.open = inFront(e.id);
        }
      } else if (e.type === "hit") {
        const mine = under(e.by, false);
        if (mine?.did) {
          mine[e.blocked ? "stopped" : "hit"] = true;
        }
        // Two rolls that meet hit each other, whoever was faster.
        const met = under(e.to, false);
        if (met?.did === "roll" && !e.blocked) {
          met.hit = true;
        }
        const guard = under(e.to, true);
        if (guard) {
          guard[e.blocked ? "blocked" : "beaten"] = true;
          open.delete(e.to);
        }
      } else if (e.type === "grab") {
        for (const p of people) {
          const late = p.press?.try ?? under(p.id, false);
          if (p.id !== e.by && late?.at === e.to && !late.grab) {
            late.taken = true;
          }
        }
        Object.assign(under(e.by, false) ?? {}, { grab: true });
      } else if (e.type === "lid") {
        Object.assign(under(e.by, false) ?? {}, { thing: true });
      } else if (e.type === "tin") {
        Object.assign(under(e.id, false) ?? {}, { thing: true });
      }
    }
    for (const [id, { of: made, since }] of open) {
      const { mode } = match.wrestlers.find((w) => w.id === id)!;
      const over =
        made.want === "guard" ? now - since > 1.2 : made.did ? mode !== "roll" : now - since > 0.5;
      if (over) {
        open.delete(id);
      }
    }
  };

  return { drive, note, tries };
}

/** Repeatable random numbers in [0, 1). */
export function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d_2b_79_f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const FRAME = 1 / 60;

/** What happened to one wrestler in a match. */
export interface Tally {
  knockouts: number;
  /** Falls out of a roll of their own, and after somebody's touch. */
  rolledOff: number;
  knockedOff: number;
  /** Stunned by their own charge. */
  selfStuns: number;
  /** Stunned by someone else. */
  stuns: number;
  grabs: number;
  /** s on the platform, and those of them without control, by what they were doing. */
  time: number;
  helpless: Partial<Record<Mode | "knocked", number>>;
}

/** Plays a whole match between `count` people and `bots` bots. */
export function playPeople(seed: number, count: number, bots: number, skill = CASUAL) {
  const random = seeded(seed);
  const people = Array.from({ length: count }, (_, i) => `person-${i + 1}`);
  const botIds = botPlayers(bots, []).map((b) => b.id);
  const match = new SumoMatch([...people, ...botIds], random);
  const driveBots = createBots(match, botIds, random);
  const { drive, note, tries } = createPeople(match, people, random, skill);
  const tallies = new Map<string, Tally>(
    match.wrestlers.map((w) => [
      w.id,
      {
        knockouts: 0,
        rolledOff: 0,
        knockedOff: 0,
        selfStuns: 0,
        stuns: 0,
        grabs: 0,
        time: 0,
        helpless: {},
      },
    ]),
  );
  const modes = new Map<string, Mode>();
  // The limit only stops a broken match from running forever.
  while (match.phase !== "over" && match.time < 320) {
    drive(FRAME);
    driveBots(FRAME);
    for (const w of match.wrestlers) {
      modes.set(w.id, w.mode);
    }
    match.update(FRAME);
    const events = match.takeEvents();
    note(events);
    if (match.phase !== "fight") {
      continue;
    }
    for (const e of events) {
      if (e.type === "out") {
        const fallen = tallies.get(e.id)!;
        if (modes.get(e.id) === "roll") {
          fallen.rolledOff++;
        } else if (e.by !== null) {
          fallen.knockedOff++;
        }
      } else if (e.type === "stun") {
        tallies.get(e.id)![e.cause === "charge" ? "selfStuns" : "stuns"]++;
      } else if (e.type === "grab") {
        tallies.get(e.by)!.grabs++;
      }
    }
    for (const w of match.wrestlers) {
      const tally = tallies.get(w.id)!;
      if (w.mode === "out") {
        continue;
      }
      tally.time += FRAME;
      const free = w.mode === "walk" || w.mode === "charge" || w.mode === "grab";
      const why = !free ? w.mode : w.knocked > 0 ? "knocked" : null;
      if (why) {
        tally.helpless[why] = (tally.helpless[why] ?? 0) + FRAME;
      }
    }
  }
  for (const [id, points] of match.points) {
    tallies.get(id)!.knockouts = points;
  }
  return {
    tries,
    people: people.map((id) => tallies.get(id)!),
    bots: botIds.map((id) => tallies.get(id)!),
  };
}

const share = (some: ReadonlyArray<Try>, is: (t: Try) => boolean) =>
  some.filter(is).length / some.length;

/** How often people get what they press A for. */
export function rates(tries: ReadonlyArray<Try>) {
  const of = (...wants: Array<Want>) => tries.filter((t) => wants.includes(t.want));
  const rolled = of("hit").filter((t) => t.did === "roll");
  const taps = of("slap").filter((t) => t.did !== null);
  // A guard nobody ran into says nothing.
  const met = of("guard").filter((t) => t.blocked || t.beaten);
  return {
    rollHits: share(rolled, (t) => t.hit || t.grab),
    openHits: share(
      rolled.filter((t) => t.open),
      (t) => t.hit || t.grab,
    ),
    rollStopped: share(rolled, (t) => t.stopped),
    slapLands: share(taps, (t) => t.did === "slap" && t.hit),
    // Presses that did nothing at all, guards aside.
    ignored: share(of("hit", "grab", "thing", "slap"), (t) => t.did === null),
    tapsMisread: share(taps, (t) => t.did === "roll"),
    holdsMisread: share(
      of("hit", "grab", "thing").filter((t) => t.did !== null),
      (t) => t.did === "slap",
    ),
    guardHolds: share(met, (t) => t.blocked),
    // Two after the same one cannot both have him.
    grabWorks: share(
      of("grab").filter((t) => !t.taken),
      (t) => t.grab,
    ),
    thingWorks: share(of("thing"), (t) => t.thing),
  };
}
