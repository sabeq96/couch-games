import { describe, expect, it } from "vite-plus/test";
import { PLAYER_COLORS } from "../colors.ts";
import { landing } from "./ball.ts";
import { botPlayers, createBots } from "./bots.ts";
import { sideOf, startSpot } from "./court.ts";
import { MATCH, VolleyMatch } from "./match.ts";
import { PLAYER } from "./player.ts";

const FRAME = MATCH.step;
/** Seconds after which a bot has certainly seen a new flight. */
const SEEN = 0.65;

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

function field(seed: number) {
  const random = seeded(seed);
  const ids = botPlayers(4, []).map((b) => b.id);
  const match = new VolleyMatch(ids, random);
  const drive = createBots(match, ids, random);
  const frame = () => {
    drive(FRAME);
    match.update(FRAME);
    return match.takeEvents();
  };
  return { match, drive, frame, ids };
}

/**
 * A rally with a ball on its way down to the left half at (-4, 0), and the two left bots on the
 * sand at `near` and on their second start spot.
 */
function incoming(seed: number, near = { x: -4, z: -2 }) {
  const f = field(seed);
  const [a, b, c, d] = f.match.players;
  f.match.phase = "rally";
  Object.assign(a.pos, near);
  Object.assign(c.pos, { x: -7, z: 3 }); // clearly the further one
  Object.assign(b.pos, startSpot("right", 0));
  Object.assign(d.pos, startSpot("right", 1));
  Object.assign(f.match.ball.pos, { x: 2, y: 4, z: 0 });
  Object.assign(f.match.ball.vel, { x: -4, y: 2, z: 0 });
  const t = landing(f.match.ball).time;
  f.match.ball.vel.x = -6 / t;
  /** Lets the bots think for `seconds` while nothing moves. */
  const think = (seconds: number) => {
    for (let s = 0; s < seconds; s += FRAME) {
      f.drive(FRAME);
    }
  };
  return { ...f, near: a, far: c, think };
}

/** Net crossings in each of the first `rallies` rallies of a match of four bots. */
function crossings(seed: number, rallies: number): Array<number> {
  const { match, frame } = field(seed);
  const out: Array<number> = [];
  let count = 0;
  let side = sideOf(match.ball.pos.x);
  for (let t = 0; t < 600 && out.length < rallies; t += FRAME) {
    const events = frame();
    if (events.some((e) => e.type === "serve")) {
      count = 0;
      side = sideOf(match.ball.pos.x);
    } else if (match.phase === "rally" && sideOf(match.ball.pos.x) !== side) {
      side = sideOf(match.ball.pos.x);
      count++;
    }
    if (events.some((e) => e.type === "point")) {
      out.push(count);
      // Short of the end of the match, so that there are as many rallies as asked for.
      Object.assign(match.score, { left: 0, right: 0 });
    }
  }
  return out;
}

describe("bot players", () => {
  it("have their own ids, names and colours, none of them taken", () => {
    const [first] = botPlayers(1, []);
    const taken = [PLAYER_COLORS[0], PLAYER_COLORS[3], first.name];
    const bots = botPlayers(4, taken);
    for (const key of ["id", "name", "color"] as const) {
      expect(new Set(bots.map((b) => b[key])).size).toBe(4);
    }
    for (const b of bots) {
      expect(taken).not.toContain(b.color);
      expect(taken).not.toContain(b.name);
    }
  });
});

describe("bots", () => {
  it("send only what a phone could send", () => {
    const { match, frame, ids } = field(1);
    const send = match.input.bind(match);
    const sent: Array<{ id: string; data: unknown }> = [];
    match.input = (id, data) => {
      sent.push({ id, data });
      send(id, data);
    };
    for (let t = 0; t < 30; t += FRAME) {
      frame();
    }
    const sticks = sent.filter(({ data }) => isStick(data));
    const presses = sent.filter(({ data }) =>
      ["a", "b"].some((button) => JSON.stringify(data) === JSON.stringify({ button, down: true })),
    );
    expect(sticks.length).toBeGreaterThan(0);
    expect(presses.length).toBeGreaterThan(0);
    expect(sticks.length + presses.length).toBe(sent.length);
    expect(sent.every((s) => ids.includes(s.id))).toBe(true);
  });

  it("touch the match only through its input", () => {
    const { match, drive, frame } = field(2);
    while (match.phase === "serve") {
      frame();
    }
    match.input = () => {};
    const state = () => JSON.stringify([match.players, match.ball, match.phase, match.touches]);
    const before = state();
    for (let i = 0; i < 120; i++) {
      drive(FRAME);
    }
    expect(state()).toBe(before);
  });

  it("serve before the ball serves itself", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { match, frame } = field(seed);
      let waited = 0;
      let serves = 0;
      for (let t = 0; t < 60; t += FRAME) {
        waited = match.phase === "serve" ? waited + FRAME : waited;
        if (frame().some((e) => e.type === "serve")) {
          serves++;
          expect(waited).toBeLessThan(MATCH.serveWait - 0.2);
          waited = 0;
        }
      }
      expect(serves).toBeGreaterThan(0);
    }
  });

  it("take a moment to react to a ball", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { near, think } = incoming(seed);
      think(0.2);
      expect(near.stick).toEqual({ x: 0, z: 0 });
      think(0.45);
      expect(near.stick).not.toEqual({ x: 0, z: 0 });
    }
  });

  it("go to where the ball lands only when the nearer of their team", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { match, near, far, think } = incoming(seed);
      think(SEEN);
      const to = landing(match.ball);
      const heading = Math.atan2(to.z - near.pos.z, to.x - near.pos.x);
      // Off by up to 1 m, seen from 2 m away.
      expect(Math.abs(Math.atan2(near.stick.z, near.stick.x) - heading)).toBeLessThan(0.55);
      expect(far.stick).toEqual({ x: 0, z: 0 });
    }
  });

  it("take the ball of a team mate who is down", () => {
    const { near, far, think } = incoming(1);
    near.mode = "down";
    think(SEEN);
    expect(far.stick.z).toBeLessThan(-0.5);
  });

  it("never both leave a ball that falls between them", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const { far, near, think } = incoming(seed);
      Object.assign(far.pos, { x: -4, z: 2 });
      think(1);
      const going = [near, far].filter((p) => Math.hypot(p.stick.x, p.stick.z) > 0);
      expect(going).toHaveLength(1);
    }
  });

  it("leave the ball to the other when they touched it last", () => {
    const { match, near, far, think } = incoming(1);
    match.touches = { team: "left", count: 1, last: near.id };
    think(SEEN);
    expect(far.stick.z).toBeLessThan(-0.5);
    expect(near.stick.x).toBeLessThanOrEqual(0); // home, not after the ball
    expect(near.stick.z).toBeCloseTo(0);
  });

  it.each([
    ["take the ball from an idle person who cannot reach it", PLAYER.reach + 0.5, true],
    ["leave the ball to an idle person who can reach it", PLAYER.reach - 0.3, false],
  ])("%s", (_, off, goes) => {
    const random = seeded(1);
    const [bot] = botPlayers(1, []);
    const match = new VolleyMatch(["me", "them", bot.id], random);
    const drive = createBots(match, [bot.id], random);
    const [person, , mate] = match.players;
    match.phase = "rally";
    Object.assign(match.ball.pos, { x: 2, y: 4, z: 0 });
    Object.assign(match.ball.vel, { x: -4, y: 2, z: 0 });
    match.ball.vel.x = -6 / landing(match.ball).time; // lands at (-4, 0)
    Object.assign(person.pos, { x: -4, z: off });
    person.stillFor = 1;
    Object.assign(mate.pos, { x: -4, z: -3 });
    for (let s = 0; s < SEEN; s += FRAME) {
      drive(FRAME);
    }
    expect(mate.stick.z > 0.5).toBe(goes);
  });

  it("win points by attacking, and not every attack wins", () => {
    let spikes = 0;
    let blocks = 0;
    let returned = 0;
    const how: Array<string> = [];
    for (let seed = 1; seed <= 10; seed++) {
      const { match, frame } = field(seed);
      /** The side whose spike is in the air. */
      let from: string | null = null;
      let ended = false;
      for (let t = 0; t < 600 && !ended; t += FRAME) {
        for (const e of frame()) {
          if (e.type === "spike" || e.type === "super" || e.type === "bump") {
            const { team } = match.players.find((p) => p.id === e.id)!;
            returned += from !== null && team !== from ? 1 : 0;
            from = e.type === "bump" ? null : team;
            spikes += e.type === "bump" ? 0 : 1;
          }
          blocks += e.type === "block" ? 1 : 0;
          if (e.type === "point") {
            how.push(e.how);
            from = null;
          }
          ended ||= e.type === "end";
        }
      }
      expect(ended).toBe(true);
    }
    const attacked = how.filter((h) => h !== "serve" && h !== "error");
    expect(attacked.length).toBeGreaterThan(how.length / 2);
    for (const way of ["spike", "drop", "block"]) {
      expect(how.filter((h) => h === way).length).toBeLessThan(how.length / 2);
    }
    expect(blocks).toBeGreaterThan(0);
    expect(returned).toBeGreaterThan(spikes / 5);
    expect(how).toContain("error");
  }, 60_000);

  it("end a rally well within half a minute, nearly always", () => {
    const lengths: Array<number> = [];
    for (let seed = 1; seed <= 10; seed++) {
      const { match, frame } = field(seed);
      let served = 0;
      for (let t = 0; t < 600 && match.phase !== "over"; t += FRAME) {
        for (const e of frame()) {
          served = e.type === "serve" ? t : served;
          if (e.type === "point") {
            lengths.push(t - served);
          }
        }
      }
    }
    lengths.sort((a, b) => a - b);
    expect(lengths[Math.floor(lengths.length / 2)]).toBeLessThan(12);
    expect(lengths.filter((s) => s > 30).length).toBeLessThan(lengths.length / 20);
  }, 60_000);

  it("rally across the net, and sometimes miss", () => {
    const rallies = Array.from({ length: 10 }, (_, i) => crossings(i + 1, 10)).flat();
    // Every rally ended.
    expect(rallies).toHaveLength(100);
    expect(rallies.filter((n) => n >= 3).length).toBeGreaterThan(30);
  }, 60_000);
});

describe("after its touch", () => {
  it("a bot steps out from under the ball", () => {
    const { match, frame } = field(1);
    const [a] = match.players;
    match.phase = "rally";
    Object.assign(a.pos, { x: -4, z: 0 });
    Object.assign(match.ball.pos, { x: -4, y: 2, z: 0 });
    Object.assign(match.ball.vel, { x: 0, y: 6, z: 0 }); // straight up off its arms
    match.touches = { team: "left", count: 1, last: a.id };
    for (let t = 0; t < SEEN + 0.5; t += FRAME) {
      frame();
    }
    const to = landing(match.ball);
    expect(Math.hypot(a.pos.x - to.x, a.pos.z - to.z)).toBeGreaterThan(PLAYER.reach);
  });
});
