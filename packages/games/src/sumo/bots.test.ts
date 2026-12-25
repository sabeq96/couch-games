import { describe, expect, it } from "vite-plus/test";
import { PLAYER_COLORS } from "../colors.ts";
import { botPlayers, createBots } from "./bots.ts";
import type { Temper } from "./bots.ts";
import { startGrab } from "./grab.ts";
import { SumoMatch } from "./match.ts";
import type { SumoEvent } from "./match.ts";
import { SUMO } from "./sumo.ts";
import type { Wrestler } from "./sumo.ts";

const FRAME = 1 / 60;

/** Repeatable random numbers in [0, 1). */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d_2b_79_f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function field(seed: number, bots = 4, people: Array<string> = [], tempers?: Array<Temper>) {
  const random = seeded(seed);
  const ids = botPlayers(bots, []).map((b) => b.id);
  const match = new SumoMatch([...people, ...ids], random);
  const drive = createBots(match, ids, random, tempers);
  /** Plays for `limit` s of match. */
  const play = (each: (events: Array<SumoEvent>) => void = () => {}, limit = 70) => {
    for (let t = 0; t < limit && match.phase !== "over";) {
      drive(FRAME);
      match.update(FRAME);
      each(match.takeEvents());
      t += FRAME;
    }
  };
  return { match, drive, play, ids };
}

const fromCentre = (w: { pos: { x: number; y: number } }) => Math.hypot(w.pos.x, w.pos.y);

/** A stick no longer than 1. */
function isStick(data: unknown): boolean {
  if (typeof data !== "object" || data === null || !("stick" in data)) {
    return false;
  }
  const s = data.stick;
  return (
    typeof s === "object" &&
    s !== null &&
    "x" in s &&
    "y" in s &&
    typeof s.x === "number" &&
    typeof s.y === "number" &&
    Math.hypot(s.x, s.y) <= 1 + 1e-9
  );
}

function isDash(data: unknown): boolean {
  return (
    typeof data === "object" &&
    data !== null &&
    "button" in data &&
    data.button === "a" &&
    "down" in data &&
    typeof data.down === "boolean"
  );
}

/** One temper among three bullies over 60 rounds: its mushroom bounces and mean m from the centre. */
function habits(temper: Temper) {
  let mushrooms = 0;
  let distance = 0;
  let frames = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const { match, play, ids } = field(seed, 4, [], [temper, "bully", "bully", "bully"]);
    const me = match.wrestlers[0];
    play((events) => {
      // Only off a roll: walkers are kicked by mushrooms too.
      if (me.mode === "roll") {
        mushrooms += events.filter((e) => e.type === "mushroom" && e.id === ids[0]).length;
      }
      if (match.phase === "fight" && me.mode !== "out") {
        distance += fromCentre(me);
        frames++;
      }
    });
  }
  return { mushrooms, distance: distance / frames };
}

/** Everything that happens in a round, as text. */
function log(seed: number): string {
  const all: Array<SumoEvent> = [];
  field(seed).play((events) => all.push(...events));
  return JSON.stringify(all);
}

/** Walks round on the circle the wrestlers start on, where no mushroom stands. */
const stroll = (me: Wrestler) => {
  const { x, y } = me.pos;
  const heading = Math.atan2(y, x) + Math.PI / 2 + (fromCentre(me) - SUMO.startRadius) * 0.5;
  return { x: Math.cos(heading), y: Math.sin(heading) };
};

/** Share of the hits that a strolling person takes among three bots, while all are in, from `from` to `to` s. */
function shareOfHits(from: number, to: number) {
  let onMe = 0;
  let hits = 0;
  for (let seed = 1; seed <= 150; seed++) {
    const { match, play } = field(seed, 3, ["me"]);
    play((events) => {
      match.input("me", { stick: stroll(match.wrestlers[0]) });
      if (match.time >= from && match.time < to && match.wrestlers.every((w) => w.mode !== "out")) {
        const blows = events.filter((e) => e.type === "hit");
        hits += blows.length;
        onMe += blows.filter((e) => e.to === "me").length;
      }
    });
  }
  expect(hits).toBeGreaterThan(200);
  return onMe / hits;
}

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);

/** One bot and "me" alone in a fight that has just begun, the middle free of mushrooms. */
function duel(seed: number, temper: Temper) {
  const { match, drive, ids } = field(seed, 1, ["me"], [temper]);
  match.layout = "gate";
  const frame = () => {
    drive(FRAME);
    match.update(FRAME);
  };
  while (match.phase === "countdown") {
    frame();
  }
  const [me, bot] = match.wrestlers;
  expect(bot.id).toBe(ids[0]);
  return { match, me, bot, frame };
}

/** Holds a wrestler where he is told, in the state he is told. */
function pin(w: Wrestler, x: number, state: Partial<Wrestler> = {}): void {
  Object.assign(w, { pos: { x, y: 0 }, vel: { x: 0, y: 0 }, heading: 0, modeTime: 0 }, state);
}

/** How far `w` faces away from `other`, rad. */
function facingOff(w: Wrestler, other: Wrestler): number {
  const off = Math.atan2(other.pos.y - w.pos.y, other.pos.x - w.pos.x) - w.heading;
  return Math.abs(Math.atan2(Math.sin(off), Math.cos(off)));
}

describe("bot players", () => {
  it("have their own ids, names and colours", () => {
    const bots = botPlayers(6, []);
    for (const key of ["id", "name", "color"] as const) {
      expect(new Set(bots.map((b) => b[key])).size).toBe(6);
    }
  });

  it("leave the names and colours that are taken", () => {
    const [first] = botPlayers(1, []);
    const taken = [PLAYER_COLORS[0], PLAYER_COLORS[3], first.name];
    for (const b of botPlayers(5, taken)) {
      expect(taken).not.toContain(b.color);
      expect(taken).not.toContain(b.name);
    }
  });
});

describe("bots", () => {
  it("send only what a phone could send", () => {
    const { match, play, ids } = field(1);
    const send = match.input.bind(match);
    const sent: Array<{ id: string; data: unknown }> = [];
    match.input = (id, data) => {
      sent.push({ id, data });
      send(id, data);
    };
    play();
    expect(sent.filter(({ data }) => isStick(data)).length).toBeGreaterThan(0);
    expect(sent.filter(({ data }) => isDash(data)).length).toBeGreaterThan(0);
    const bad = sent.filter((s) => !ids.includes(s.id) || !(isStick(s.data) || isDash(s.data)));
    expect(bad).toEqual([]);
  });

  it("touch the match only through its input", () => {
    const { match, drive } = field(2);
    match.update(4);
    match.input = () => {};
    const state = () => JSON.stringify([match.wrestlers, match.mushrooms]);
    const before = state();
    for (let i = 0; i < 120; i++) {
      drive(FRAME);
    }
    expect(state()).toBe(before);
    expect(match.takeEvents().length).toBeGreaterThan(0); // the renderer's events are still there
  });

  it("play the same match from the same seed", () => {
    expect(log(5)).toBe(log(5));
    expect(log(5)).not.toBe(log(6));
  });

  it("do not all pick on someone who stands still", () => {
    let onMe = 0;
    let hits = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const { play } = field(seed, 3, ["me"]);
      let meIn = true;
      play((events) => {
        for (const e of events) {
          if (e.type === "out" && e.id === "me") {
            meIn = false;
          } else if (e.type === "hit" && meIn) {
            hits++;
            onMe += e.to === "me" ? 1 : 0;
          }
        }
      });
    }
    expect(hits).toBeGreaterThan(60);
    expect(onMe / hits).toBeLessThan(0.5);
  }, 30_000);

  it("go for each other before they go for a person, at the start", () => {
    // While all are in, an even share would be a quarter.
    const before = shareOfHits(0, 30);
    const after = shareOfHits(30, 70);
    expect(before).toBeLessThan(0.2);
    expect(after).toBeGreaterThan(before);
  }, 60_000);

  it("go for someone just standing in the middle rather than someone walking near the rim", () => {
    let first = 0;
    for (const seed of SEEDS) {
      const { match, drive } = field(seed, 1, ["stander", "walker"], ["bully"]);
      match.layout = "gate";
      while (match.phase === "countdown") {
        drive(FRAME);
        match.update(FRAME);
      }
      const [stander, walker, bot] = match.wrestlers;
      // Both 4 m from the bot, on either side of it.
      let launched = false;
      for (let t = 0; t < 10 && !launched; t += FRAME) {
        pin(stander, 0);
        pin(walker, 8, { vel: { x: 0, y: SUMO.walk.speed } });
        if (bot.mode === "walk") {
          pin(bot, 4, { heading: bot.heading });
        }
        drive(FRAME);
        match.update(FRAME);
        launched = match.takeEvents().some((e) => e.type === "launch");
      }
      first += facingOff(bot, stander) < Math.PI / 2 ? 1 : 0;
    }
    expect(first / SEEDS.length).toBeGreaterThan(0.9);
  });

  it("start no attack in the first two seconds", () => {
    for (let seed = 1; seed <= 60; seed++) {
      // Turtles may dig in whenever somebody walks up to them.
      const { match, play } = field(seed, 4, [], ["bully", "trickster"]);
      play(() => {
        if (match.wrestlers.some((w) => w.mode === "charge")) {
          expect(match.time).toBeGreaterThan(2);
        }
      }, 6);
    }
  });

  it("sometimes charge too long, but not often", () => {
    let dizzy = 0;
    let launches = 0;
    for (let seed = 1; seed <= 60; seed++) {
      field(seed).play((events) => {
        dizzy += events.filter((e) => e.type === "stun" && e.cause === "charge").length;
        launches += events.filter((e) => e.type === "launch").length;
      });
    }
    expect(dizzy).toBeGreaterThan(0);
    expect(dizzy / launches).toBeLessThan(0.15);
  }, 30_000);

  it("as a trickster, aim elsewhere and swing onto the target just before letting go", () => {
    let launches = 0;
    let swung = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const { match, me, bot, frame } = duel(seed, "trickster");
      const offs: Array<number> = [];
      let launched = false;
      for (let t = 0; t < 6 && !launched; t += FRAME) {
        pin(me, -2.5, { mode: "walk", heading: Math.PI });
        if (bot.mode === "charge") {
          offs.push(facingOff(bot, me));
        } else {
          // Facing "me" already, and too far from every mushroom for a bank shot.
          Object.assign(bot, { pos: { x: 2.5, y: 0 }, heading: Math.PI });
        }
        frame();
        launched = match.takeEvents().some((e) => e.type === "launch" && e.id === bot.id);
      }
      if (launched) {
        launches++;
        // 0.35 s before the end it still faced away.
        const early = offs.slice(0, -Math.round(0.35 / FRAME));
        swung += Math.max(0, ...early) > 0.6 && offs.at(-1)! < 0.35 ? 1 : 0;
      }
    }
    expect(launches).toBeGreaterThan(0.8 * 200);
    expect(swung / launches).toBeGreaterThan(0.7);
  });

  it("attack soon after getting their feet back, rather than resting again", () => {
    for (const seed of SEEDS) {
      const { me, bot, frame } = duel(seed, "turtle");
      const helpless = 7.5; // s, longer than any rest, also at the start of a round
      let waited = 0;
      for (let t = 0; t < helpless + 3 && bot.mode !== "charge"; t += FRAME) {
        pin(me, -2, { mode: "walk", heading: Math.PI });
        if (t < helpless) {
          pin(bot, 2, { knocked: 1 });
        } else {
          bot.knocked = 0;
          waited += FRAME;
        }
        frame();
      }
      // Two looks: one to pick a target, one to go for it.
      expect(waited).toBeLessThan(1);
    }
  });

  it("have temper: turtles keep to the centre, tricksters use the mushrooms", () => {
    const [bully, turtle, trickster] = (["bully", "turtle", "trickster"] as const).map(habits);
    expect(turtle.distance).toBeLessThan(bully.distance - 0.5);
    expect(trickster.mushrooms).toBeGreaterThan(1.5 * bully.mushrooms);
  }, 60_000);
});

/** Share of the seeds in which `happens` comes true. */
const share = (happens: (seed: number) => boolean) => SEEDS.filter(happens).length / SEEDS.length;

/** Runs a duel for `seconds`, or until an event satisfies `until`. */
function watch(
  d: ReturnType<typeof duel>,
  seconds: number,
  until: (e: SumoEvent) => boolean,
  each = () => {},
) {
  for (let t = 0; t < seconds; t += FRAME) {
    each();
    d.frame();
    if (d.match.takeEvents().some(until)) {
      return true;
    }
  }
  return false;
}

/** How often a bot's guard stuns "me" rolling at it. */
const guarded = (temper: Temper) =>
  share((seed) => {
    const d = duel(seed, temper);
    pin(d.bot, 0);
    const at = { ...d.bot.pos };
    const from = { x: -9, y: 0 };
    Object.assign(d.me, { pos: from, mode: "roll", modeTime: 0, vel: { x: 14, y: 0 } });
    return watch(
      d,
      1,
      (e) => e.type === "stun" && e.cause === "guard" && e.id === "me",
      () => {
        if (d.me.mode === "roll") {
          Object.assign(d.bot, { pos: { ...at }, vel: { x: 0, y: 0 } });
        }
      },
    );
  });

describe("bots with the new moves", () => {
  it("walk uphill during a tilt", () => {
    const d = duel(1, "bully");
    pin(d.me, 0, { pos: { x: 8, y: 8 } });
    pin(d.bot, -8);
    d.match.lid.tilt = { dir: Math.PI, warn: 0, left: 5, by: "me" };
    watch(d, 1.5, () => false);
    expect(d.bot.pos.x).toBeGreaterThan(-7);
  });

  it("aim their throw at the nearest edge", () => {
    const d = duel(1, "bully");
    pin(d.bot, 6, { heading: Math.PI });
    pin(d.me, 4, { mode: "stunned" });
    startGrab(d.bot, d.me);
    expect(watch(d, 1.2, (e) => e.type === "throw")).toBe(true);
    expect(Math.cos(d.bot.heading)).toBeGreaterThan(0.9);
  });

  it("roll into a stunned wrestler to grab them", () => {
    expect(
      share((seed) => {
        const d = duel(seed, "bully");
        pin(d.bot, 1);
        const got = watch(
          d,
          4,
          (e) => e.type === "grab",
          () => {
            if (d.me.mode === "stunned" || d.me.mode === "walk") {
              pin(d.me, -4, { mode: "stunned" });
            }
          },
        );
        return got;
      }),
    ).toBeGreaterThan(0.8);
  });

  it("step aside from an anchovy", () => {
    expect(
      share((seed) => {
        const d = duel(seed, "bully");
        pin(d.me, 0, { pos: { x: -8, y: 8 } });
        pin(d.bot, 0);
        const pos = { x: 14, y: 0 };
        d.match.tins.anchovies.push({
          id: 1,
          by: "me",
          target: d.bot.id,
          pos,
          vel: { x: -10, y: 0 },
        });
        return !watch(d, 1.6, (e) => e.type === "splat");
      }),
    ).toBeGreaterThan(0.6);
  });

  it("guard late enough that it holds when the roll lands, turtles most", () => {
    const turtle = guarded("turtle");
    expect(turtle).toBeGreaterThan(0.45);
    expect(guarded("bully")).toBeLessThan(turtle - 0.2);
  });

  it("slap whoever charges within reach", () => {
    expect(
      share((seed) => {
        const d = duel(seed, "bully");
        pin(d.bot, 0);
        // Not at the first look every time: people have to get their charges off too.
        return watch(
          d,
          4,
          (e) => e.type === "slap" && e.id === d.bot.id,
          () => {
            pin(d.me, -2.8, { mode: "charge" });
            // Held where he is, so that it stays within reach; he may turn.
            Object.assign(d.bot, { pos: { x: 0, y: 0 }, vel: { x: 0, y: 0 } });
          },
        );
      }),
    ).toBeGreaterThan(0.7);
  });

  it("burst a tin when the way is clear, as a trickster", () => {
    expect(
      share((seed) => {
        const d = duel(seed, "trickster");
        d.match.tins.tins = [{ id: 99, pos: { x: 0, y: 0 } }];
        pin(d.bot, -5);
        return watch(
          d,
          8,
          (e) => e.type === "tin",
          () => pin(d.me, 0, { pos: { x: 7, y: 7 } }),
        );
      }),
    ).toBeGreaterThan(0.5);
  });
});
