// For tests only: plays whole matches with the people of `human.ts` and counts how it went for them.
import { landing } from "./ball.ts";
import { createBots } from "./bots.ts";
import { isIn, sideOf } from "./court.ts";
import type { Team } from "./court.ts";
import { createHumans } from "./human.ts";
import type { HumanOptions } from "./human.ts";
import { MATCH, VolleyMatch } from "./match.ts";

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

/** A ball that came over to a side, until it is gone again. */
interface Visit {
  team: Team;
  /** Off a spike or a block. */
  struck: boolean;
  touches: number;
}

const share = (part: number, of: number) => part / Math.max(1, of);
const isPerson = (id: string) => id.startsWith("h");

/** What is counted, over all matches. */
const nothing = () => ({
  came: 0,
  touched: 0,
  touches: 0,
  three: 0,
  soft: 0,
  softTouched: 0,
  hard: 0,
  hardTouched: 0,
  swings: 0,
  hits: 0,
  power: 0,
  perfect: 0,
  super: 0,
  receives: 0,
  clean: 0,
  dives: 0,
  saves: 0,
  rallies: 0,
  inPlay: 0,
  ended: 0,
  left: 0,
});

/**
 * Plays `matches` matches. `seats` says who has each place in join order, so the first and the third are a
 * team: h is a person, b a bot. What a side does counts if it is made up of people alone; if no side
 * is, both count.
 */
export function playtest(seats: string, matches: number, options: HumanOptions = {}) {
  const n = nothing();
  const times: Array<number> = [];
  for (let seed = 1; seed <= matches; seed++) {
    const random = seeded(seed);
    const ids = seats.split("").map((s, i) => s + i);
    const match = new VolleyMatch(ids, random);
    const people = createHumans(match, ids.filter(isPerson), random, options);
    const bots = createBots(
      match,
      ids.filter((id) => !isPerson(id)),
      random,
    );
    const teamOf = (id: string) => match.players.find((p) => p.id === id)!.team;
    const all = (["left", "right"] as const).filter((team) =>
      ids.every((id) => teamOf(id) !== team || isPerson(id)),
    );
    let visit: Visit | null = null;
    let struck = false;
    let crossings = 0;
    /** Who has swung in the jump they are in. */
    const swung = new Set<string>();

    const close = () => {
      if (visit && (all.length === 0 || all.includes(visit.team))) {
        const touched = visit.touches > 0 ? 1 : 0;
        n.came++;
        n.touched += touched;
        n.touches += visit.touches;
        n.three += visit.touches >= MATCH.touches ? 1 : 0;
        n[visit.struck ? "hard" : "soft"]++;
        n[visit.struck ? "hardTouched" : "softTouched"] += touched;
      }
      visit = null;
    };
    const swing = (id: string) => {
      n.swings += swung.has(id) ? 0 : 1;
      swung.add(id);
    };

    let time = 0;
    for (; time < 1200 && match.phase !== "over"; time += MATCH.step) {
      people(MATCH.step);
      bots(MATCH.step);
      match.update(MATCH.step);
      for (const p of match.players.filter((p) => isPerson(p.id))) {
        if (p.mode !== "air") {
          swung.delete(p.id);
        } else if (p.armed) {
          swing(p.id);
        }
      }
      n.inPlay += match.phase === "rally" ? MATCH.step : 0;
      for (const e of match.takeEvents()) {
        if (e.type === "serve") {
          n.rallies++;
          struck = false;
          crossings = 0;
        } else if (e.type === "block") {
          struck = true;
        } else if (e.type === "point") {
          close();
        } else if (e.type === "dive" && isPerson(e.id)) {
          n.dives++;
        } else if (e.type === "bump" || e.type === "spike" || e.type === "super") {
          struck = e.type !== "bump";
          if (visit) {
            visit.touches++;
          }
          if (!isPerson(e.id)) {
            continue;
          }
          if (e.type === "bump") {
            // The third goes over: no receive.
            n.receives += match.touches.count < MATCH.touches ? 1 : 0;
            n.clean += e.clean ? 1 : 0;
            n.saves += e.save ? 1 : 0;
          } else {
            swing(e.id);
            n.hits++;
            n.super += e.type === "super" ? 1 : 0;
            n.perfect += e.type === "super" || e.perfect ? 1 : 0;
            n.power += e.type === "spike" && e.powered ? 1 : 0;
          }
        }
      }
      if (match.phase === "rally" && match.crossings !== crossings) {
        crossings = match.crossings;
        close();
        const at = landing(match.ball);
        // One on its way out is best left alone.
        visit = isIn(at.x, at.z) ? { team: sideOf(at.x), struck, touches: 0 } : null;
      }
    }
    times.push(time / 60);
    n.ended += match.phase === "over" ? 1 : 0;
    n.left += match.score.left > match.score.right ? 1 : 0;
  }
  return {
    /** Of the balls that came to a side. */
    touched: share(n.touched, n.came),
    softTouched: share(n.softTouched, n.soft),
    hardTouched: share(n.hardTouched, n.hard),
    touches: share(n.touches, n.came),
    threeTouches: share(n.three, n.came),
    threeOnceTouched: share(n.three, n.touched),
    /** Of the jumps with A pressed. */
    swingsHit: share(n.hits, n.swings),
    /** Of the spikes. */
    strong: share(n.power + n.perfect, n.hits),
    /** Of the first and second touches. */
    receivesPerfect: share(n.clean, n.receives),
    /** A match, by all its people together; the super ones are among the perfect. */
    spikes: n.hits / matches,
    power: n.power / matches,
    perfect: n.perfect / matches,
    super: n.super / matches,
    dives: n.dives / matches,
    saves: n.saves / matches,
    rallySeconds: share(n.inPlay, n.rallies),
    minutes: times.reduce((sum, t) => sum + t, 0) / matches,
    longestMinutes: Math.max(...times),
    ended: n.ended / matches,
    /** How often the team of the first seat wins. */
    firstWins: n.left / matches,
  };
}
