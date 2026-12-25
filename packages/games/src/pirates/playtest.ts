import { createBots } from "./bots.ts";
import { createHumans } from "./human.ts";
import type { Deed, Skill } from "./human.ts";
import { PIRATES, angleDelta, newShip, sail } from "./ship.ts";
import { seeded, started } from "./testing.ts";

// Only for tests: whole matches with people in them, and what they were like.

const LONGEST = 600; // s
/** s after a deed in which its hit still counts. */
const LATE = 0.3;

/** `matches` with this many people and bots. Rates are per person. */
export function playtest(people: number, bots: number, skill: Skill, matches: number) {
  const ids = Array.from({ length: people }, (_, i) => `p${i}`);
  const botIds = Array.from({ length: bots }, (_, i) => `bot-${i}`);
  const tried = { tap: 0, aim: 0, ram: 0 };
  const hit = { tap: 0, aim: 0, ram: 0 };
  const lengths: Array<number> = [];
  const sum = { sinks: 0, sunk: 0, takes: 0, bounces: 0, held: 0, stunned: 0, afloat: 0, wins: 0 };
  const scores = { people: 0, all: 0 };
  const byBots = { shots: 0, hits: 0, rams: 0, sinks: 0, held: 0, afloat: 0 };
  for (let seed = 1; seed <= matches; seed++) {
    const match = started([...ids, ...botIds], seeded(seed));
    const last = new Map<string, Deed>();
    /** Until when a ram of somebody may still hit; it can only hit once. */
    const rams = new Map<string, number>();
    const drivePeople = createHumans(match, ids, skill, seeded(seed + 1000), (id, deed) => {
      if (deed !== "ram") {
        tried[deed]++;
        last.set(id, deed);
      } else if (match.ships.find((s) => s.id === id)!.ramming) {
        tried.ram++;
        rams.set(id, Infinity);
      }
    });
    const driveBots = createBots(match, botIds, seeded(seed + 2000));
    while (match.phase === "sail" && match.time < LONGEST) {
      drivePeople(1 / 60);
      driveBots(1 / 60);
      match.update(1 / 60);
      for (const ship of match.ships) {
        if (ids.includes(ship.id) && ship.sunk === 0) {
          sum.afloat += 1 / 60;
          sum.stunned += ship.stunned > 0 ? 1 / 60 : 0;
          sum.held += match.chests.some((c) => c.holder === ship.id) ? 1 / 60 : 0;
          if (!ship.ramming && rams.get(ship.id) === Infinity) {
            rams.set(ship.id, match.time + LATE);
          }
        }
      }
      for (const ship of match.ships) {
        if (botIds.includes(ship.id) && ship.sunk === 0) {
          byBots.afloat += 1 / 60;
          byBots.held += match.chests.some((c) => c.holder === ship.id) ? 1 / 60 : 0;
        }
      }
      for (const e of match.takeEvents()) {
        if (e.type === "hit" && ids.includes(e.by)) {
          if (e.kind === "shot") {
            hit[last.get(e.by)!]++;
          } else if ((rams.get(e.by) ?? 0) > match.time) {
            hit.ram++;
            rams.delete(e.by);
          }
        } else if (e.type === "hit") {
          byBots[e.kind === "shot" ? "hits" : "rams"]++;
        } else if (e.type === "fire" && botIds.includes(e.by)) {
          byBots.shots++;
        } else if (e.type === "sink") {
          sum.sinks += ids.includes(e.by) ? 1 : 0;
          byBots.sinks += ids.includes(e.by) ? 0 : 1;
          sum.sunk += ids.includes(e.id) ? 1 : 0;
        } else if (e.type === "take" && ids.includes(e.id)) {
          sum.takes++;
        } else if (e.type === "bounce" && ids.includes(e.id)) {
          sum.bounces++;
        }
      }
    }
    lengths.push(match.time);
    for (const { playerId, score } of match.result().scores) {
      scores.all += score;
      scores.people += ids.includes(playerId) ? score : 0;
    }
    sum.wins += ids.includes(match.result().scores[0].playerId) ? 1 : 0;
  }
  const minutes = (lengths.reduce((a, b) => a + b, 0) / 60) * people;
  const each = matches * people;
  return {
    /** Shares of the shots fired and the rams started that hit. */
    taps: hit.tap / tried.tap,
    aimed: hit.aim / tried.aim,
    rams: hit.ram / tried.ram,
    /** Hits a minute, of either kind. */
    shotHits: (hit.tap + hit.aim) / minutes,
    ramHits: hit.ram / minutes,
    /** Per match. */
    sinks: sum.sinks / each,
    sunk: sum.sunk / each,
    /** Per minute. */
    takes: sum.takes / minutes,
    bounces: sum.bounces / minutes,
    /** Shares of the time afloat. */
    held: sum.held / sum.afloat,
    stunned: sum.stunned / sum.afloat,
    /** s of a match in the middle. */
    length: lengths.sort((a, b) => a - b)[Math.floor(matches / 2)],
    longest: lengths.at(-1)!,
    /** Share of matches a person won. */
    wins: sum.wins / matches,
    /** Their share of all scores, by how many of the ships are theirs: 1 = as good as the bots. */
    worth: ((scores.people / scores.all) * (people + bots)) / people,
    /** Share of the shots of bots that hit, and what a bot does in a match. */
    botShots: byBots.hits / byBots.shots,
    botRams: byBots.rams / (matches * bots),
    botSinks: byBots.sinks / (matches * bots),
    botHeld: byBots.held / byBots.afloat,
  };
}

/** How a ship at full speed gets to go within 10° of a stick that went `turn` rad to the side. */
export function answer(turn: number, ramming = false) {
  const ship = newShip("a");
  ship.vel = { x: ramming ? PIRATES.ram.speed : PIRATES.sail.speed, y: 0 };
  ship.ramming = ramming;
  ship.ramTime = ramming ? PIRATES.ram.full * 0.75 : 0;
  ship.stick = { x: Math.cos(turn), y: Math.sin(turn) };
  let time = 0;
  let slide = 0; // m sideways of the bow
  let most = 0; // rad between the bow and where it goes
  const course = () => Math.atan2(ship.vel.y, ship.vel.x);
  while (Math.abs(angleDelta(course(), turn)) > (10 * Math.PI) / 180 && time < 5) {
    sail(ship, PIRATES.step);
    time += PIRATES.step;
    const drift = angleDelta(ship.heading, course());
    slide += Math.abs(Math.hypot(ship.vel.x, ship.vel.y) * Math.sin(drift)) * PIRATES.step;
    most = Math.max(most, Math.abs(drift));
  }
  return { time, slide, most };
}
