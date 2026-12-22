import { describe, expect, it } from "vite-plus/test";
import { PLAYER_COLORS } from "../colors.ts";
import { RINGS } from "./arena.ts";
import { botPlayers, createBots } from "./bots.ts";
import type { Temper } from "./bots.ts";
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
  /** Plays until the first round is decided, or `limit` s. */
  const play = (each: (events: Array<SumoEvent>) => void = () => {}, limit = 70) => {
    for (let t = 0; t < limit && (match.phase === "countdown" || match.phase === "fight");) {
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
    data.button === "dash" &&
    "down" in data &&
    typeof data.down === "boolean"
  );
}

/** One temper among three bullies over 60 rounds: its drum bounces and mean m from the centre. */
function habits(temper: Temper) {
  let drums = 0;
  let distance = 0;
  let frames = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const { match, play, ids } = field(seed, 4, [], [temper, "bully", "bully", "bully"]);
    const me = match.wrestlers[0];
    play((events) => {
      drums += events.filter((e) => e.type === "drum" && e.id === ids[0]).length;
      if (match.phase === "fight" && me.mode !== "out") {
        distance += fromCentre(me);
        frames++;
      }
    });
  }
  return { drums, distance: distance / frames };
}

/** Everything that happens in a round, as text. */
function log(seed: number): string {
  const all: Array<SumoEvent> = [];
  field(seed).play((events) => all.push(...events));
  return JSON.stringify(all);
}

/** Walks round on the circle the wrestlers start on, where no drum stands. */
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

/** One bot and "me" alone in a fight that has just begun, the middle free of drums. */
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
  it("only walk and dash, like a player", () => {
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
    const state = () => JSON.stringify([match.wrestlers, match.pickups, match.drums]);
    const before = state();
    for (let i = 0; i < 120; i++) {
      drive(FRAME);
    }
    expect(state()).toBe(before);
    expect(match.takeEvents().length).toBeGreaterThan(0); // the renderer's events are still there
  });

  it("leave a cracking ring", () => {
    let warned = 0;
    let left = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const { match, play } = field(seed);
      let onRing: Array<string> = [];
      play((events) => {
        for (const e of events) {
          if (e.type === "crack") {
            const edge = RINGS[e.ring + 1];
            onRing = match.wrestlers
              .filter((w) => w.mode !== "out" && fromCentre(w) >= edge)
              .map((w) => w.id);
          } else if (e.type === "drop") {
            // Whoever was knocked out before the drop had no chance to leave.
            const fell = new Set(events.flatMap((o) => (o.type === "out" ? [o.id] : [])));
            const still = onRing.filter(
              (id) => fell.has(id) || match.wrestlers.find((w) => w.id === id)!.mode !== "out",
            );
            warned += still.length;
            left += still.filter((id) => !fell.has(id)).length;
          }
        }
      });
    }
    expect(warned).toBeGreaterThan(150);
    expect(left / warned).toBeGreaterThanOrEqual(0.93);
  }, 60_000);

  it("play the same match from the same seed", () => {
    expect(log(5)).toBe(log(5));
    expect(log(5)).not.toBe(log(6));
  });

  it("finish the round when the only person is out", () => {
    for (let seed = 1; seed <= 10; seed++) {
      const { match, play } = field(seed, 3, ["me"]);
      match.wrestlers[0].pos = { x: 50, y: 0 };
      play();
      expect(match.phase).toBe("roundEnd");
    }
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

  it("go for each other before they go for a person, until the first ring falls", () => {
    // While all are in, an even share would be a quarter.
    const before = shareOfHits(0, SUMO.platform.drops[0]);
    const after = shareOfHits(SUMO.platform.drops[0], Infinity);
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

  it("start no attack in the first two seconds of a round", () => {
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
        dizzy += events.filter((e) => e.type === "dizzy").length;
        launches += events.filter((e) => e.type === "launch").length;
      });
    }
    expect(dizzy).toBeGreaterThan(0);
    expect(dizzy / launches).toBeLessThan(0.15);
  }, 30_000);

  it.each(["charge", "roll"] as const)("as a turtle, dig in facing a %s at them", (mode) => {
    // Too far for an attack of its own, so a charge can only be a guard.
    const dugIn = SEEDS.filter((seed) => {
      const { me, bot, frame } = duel(seed, "turtle");
      pin(bot, 3.2);
      let facing = Infinity;
      for (let t = 0; t < 1; t += FRAME) {
        pin(me, bot.pos.x - 6.5, { mode, vel: { x: mode === "roll" ? 8 : 0, y: 0 } });
        me.heading = Math.atan2(bot.pos.y, 6.5);
        frame();
        if (bot.mode === "charge") {
          facing = Math.min(facing, facingOff(bot, me));
        }
      }
      return facing < 0.3;
    });
    expect(dugIn.length).toBeGreaterThan(0.6 * SEEDS.length);
  });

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
          // Facing "me" already, and too far from every drum for a bank shot.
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
      const helpless = 4.5; // s, longer than any rest, also at the start of a round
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

  it("keep away from someone with spikes instead of waiting for him", () => {
    let frames = 0;
    let fleeing = 0;
    for (const seed of SEEDS) {
      const { match, me, bot, frame } = duel(seed, "bully");
      pin(me, -3);
      pin(bot, 2);
      for (let t = 0; t < 4; t += FRAME) {
        me.spikes = 1;
        const dx = bot.pos.x - me.pos.x;
        const dy = bot.pos.y - me.pos.y;
        const d = Math.hypot(dx, dy);
        match.input(me.id, { stick: { x: dx / d, y: dy / d } });
        frame();
        // It needs up to 0.9 s to notice.
        if (t > 1) {
          frames++;
          fleeing += (bot.stick.x * dx + bot.stick.y * dy) / d > 0.2 ? 1 : 0;
        }
      }
    }
    expect(fleeing / frames).toBeGreaterThan(0.9);
  });

  it("move away from someone with spikes close by, even while resting", () => {
    let frames = 0;
    let away = 0;
    for (const seed of SEEDS) {
      const { me, bot, frame } = duel(seed, "turtle");
      pin(bot, 2.5);
      // He stands beside the bot looking elsewhere, so nothing warns of a charge or a walk at it.
      for (let t = 0; t < 1.6; t += FRAME) {
        pin(me, 0, { mode: "walk", heading: Math.PI, spikes: 1 });
        frame();
        if (t > 1) {
          frames++;
          const gap = Math.hypot(bot.pos.x - me.pos.x, bot.pos.y - me.pos.y);
          away += gap > 3 ? 1 : 0;
        }
      }
    }
    expect(away / frames).toBeGreaterThan(0.9);
  });

  it("see to a roll at them before moving away from spikes", () => {
    const dugIn = SEEDS.filter((seed) => {
      const { match, drive } = field(seed, 1, ["spiky", "roller"], ["turtle"]);
      match.layout = "gate";
      while (match.phase === "countdown") {
        drive(FRAME);
        match.update(FRAME);
      }
      const [spiky, roller, bot] = match.wrestlers;
      let facing = Infinity;
      for (let t = 0; t < 2 && facing > 0.3; t += FRAME) {
        if (bot.mode !== "charge") {
          pin(bot, 3);
        }
        // Beside the bot, looking elsewhere.
        pin(spiky, 3, { pos: { x: 3, y: 3.2 }, heading: Math.PI / 2, spikes: 1 });
        pin(roller, bot.pos.x - 6.5, { mode: "roll", vel: { x: 8, y: 0 } });
        drive(FRAME);
        match.update(FRAME);
        if (bot.mode === "charge") {
          facing = Math.min(facing, facingOff(bot, roller));
        }
      }
      return facing <= 0.3;
    });
    expect(dugIn.length).toBeGreaterThan(0.5 * SEEDS.length);
  });

  it("have temper: turtles keep to the centre, tricksters use the drums", () => {
    const [bully, turtle, trickster] = (["bully", "turtle", "trickster"] as const).map(habits);
    expect(turtle.distance).toBeLessThan(bully.distance - 0.5);
    expect(trickster.drums).toBeGreaterThan(2 * bully.drums);
  }, 60_000);
});
