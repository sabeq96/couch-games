import { describe, expect, it } from "vite-plus/test";
import { PLAYER_COLORS } from "../colors.ts";
import { RINGS } from "./arena.ts";
import { botPlayers, createBots } from "./bots.ts";
import type { Temper } from "./bots.ts";
import { SumoMatch } from "./match.ts";
import type { SumoEvent } from "./match.ts";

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
    play(() => {
      if (match.phase === "fight" && me.mode !== "out") {
        distance += fromCentre(me);
        frames++;
      }
    });
    drums += match.stats.get(ids[0])!.drums;
  }
  return { drums, distance: distance / frames };
}

/** Everything that happens in a round, as text. */
function log(seed: number): string {
  const all: Array<SumoEvent> = [];
  field(seed).play((events) => all.push(...events));
  return JSON.stringify(all);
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
    for (let seed = 1; seed <= 60; seed++) {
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
    expect(warned).toBeGreaterThan(20);
    expect(left / warned).toBeGreaterThanOrEqual(0.9);
  });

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
  });

  it("have temper: turtles keep to the centre, tricksters use the drums", () => {
    const [bully, turtle, trickster] = (["bully", "turtle", "trickster"] as const).map(habits);
    expect(turtle.distance).toBeLessThan(bully.distance - 0.5);
    expect(trickster.drums).toBeGreaterThan(2 * bully.drums);
  });
});
