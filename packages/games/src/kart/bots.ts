import { PLAYER_COLORS, NO_COLOR } from "../colors.ts";
import { KART } from "./kart.ts";
import type { Race } from "./race.ts";
import { progress } from "./race.ts";
import {
  CUT_LENGTH,
  PADS,
  POUNCE,
  SHORTCUT,
  alongDelta,
  angleDelta,
  cutPointAt,
  offset,
} from "./track.ts";

const NAMES = ["Bolt", "Turbo", "Piston", "Diesel", "Nitro", "Sparky", "Rusty", "Clutch", "Gizmo"];

const BOT = {
  /** Own pace of the slowest and the fastest bot, as a fraction of maxSpeed. */
  pace: [0.8, 0.98] as const,
  /** Never slower than this, however far ahead of its player it is. */
  minPace: 0.75,
  /** Pace lost or gained at `gap` m or more ahead of or behind the player it races. */
  rubber: { gap: 40, pace: 0.14 },
  /** m ahead it steers for, and stick per rad off that aim. */
  look: 10,
  steer: 3,
  /** Every `change` s (from, to) it picks a new line within `lane` m of the centre. */
  lane: 4.5,
  change: [2, 4] as const,
  /** It goes for a boost pad within `padSight` m this often. */
  padSight: 70,
  padChance: 0.5,
  /**
   * It takes the shortcut this often, and then this often lets off the gas `shy` m before the jump
   * and drops in the pool.
   */
  cutChance: 0.35,
  botchChance: 0.15,
  shy: 22,
  /** It sees the cat's jump coming this often. */
  dodgeChance: 0.6,
  /** Seconds (from, to) it holds an item before using it. */
  hold: [0.5, 5] as const,
};

export interface BotPlayer {
  id: string;
  name: string;
  color: string;
}

/** `count` bots in the palette colours not in `taken`. */
export function botPlayers(count: number, taken: ReadonlyArray<string> = []): Array<BotPlayer> {
  const colors = PLAYER_COLORS.filter((c) => !taken.includes(c));
  return Array.from({ length: count }, (_, i) => ({
    id: `bot-${i + 1}`,
    name: NAMES[i] ?? `Bot ${i + 1}`,
    color: colors[i] ?? NO_COLOR,
  }));
}

/** Drives the karts `ids` through the same input as players; call the result before each update. */
export function createBots(
  race: Race,
  ids: ReadonlyArray<string>,
  random: () => number = Math.random,
): (dt: number) => void {
  const between = ([from, to]: readonly [number, number]) => from + random() * (to - from);
  const bots = ids.map((id, i) => ({
    kart: race.karts.find((k) => k.id === id)!,
    // Shared out over the players, so each has company wherever they are.
    rival: race.players[i % race.players.length],
    pace: between(BOT.pace),
    lane: 0,
    laneLeft: 0,
    holdLeft: between(BOT.hold),
    /** Whether it takes the shortcut this time round; null until it gets near. */
    cuts: null as boolean | null,
    botches: false,
    /** Whether it keeps clear of the cat this jump; null while the cat rests. */
    dodges: null as boolean | null,
  }));

  return (dt) => {
    for (const b of bots) {
      const k = b.kart;
      b.laneLeft -= dt;
      if (b.laneLeft <= 0) {
        b.laneLeft = between(BOT.change);
        const pads = PADS.filter((p) => {
          const ahead = alongDelta(k.along, p.along);
          return ahead > 0 && ahead < BOT.padSight;
        });
        b.lane =
          pads.length > 0 && random() < BOT.padChance
            ? pads[Math.floor(random() * pads.length)].lateral
            : between([-BOT.lane, BOT.lane]);
      }

      /** m to the shortcut's entrance, negative past it. */
      const toCut = alongDelta(k.along, SHORTCUT.from);
      if (k.fall > 0) {
        // Once in the pool is enough: it goes the long way this time.
        b.cuts = false;
      } else if (k.cut === null) {
        if (toCut > 60 || toCut < -40) {
          b.cuts = null;
        } else if (toCut < 40 && b.cuts === null) {
          b.cuts = random() < BOT.cutChance;
          b.botches = b.cuts && random() < BOT.botchChance;
        }
      }
      const toCat = alongDelta(k.along, POUNCE.along);
      b.dodges = race.cat.phase === "rest" ? null : (b.dodges ?? random() < BOT.dodgeChance);
      // The outside of the cat's corner, while it warns or jumps.
      const lane = b.dodges && toCat > -8 && toCat < 50 ? -race.cat.side * 4 : b.lane;
      /** How far along the board it aims; 0 or less: it aims along the road. */
      const d = k.cut !== null ? k.cut + BOT.look : b.cuts ? BOT.look - toCut : 0;
      const aim =
        d <= 0
          ? offset(k.along + BOT.look, lane).pos
          : d < CUT_LENGTH
            ? cutPointAt(d).pos
            : offset(SHORTCUT.to + d - CUT_LENGTH, 0).pos;
      // Off where it travels, which in a drift is not quite where it points.
      const off = angleDelta(k.heading - k.slip, Math.atan2(aim.y - k.pos.y, aim.x - k.pos.x));
      race.input(k.id, { stick: { x: off * BOT.steer, y: 0 } });

      const { gap, pace } = BOT.rubber;
      const lead = Math.max(-1, Math.min(1, (progress(k) - progress(b.rival)) / gap));
      const target = Math.max(BOT.minPace, b.pace - lead * pace) * KART.maxSpeed;
      const { lip } = SHORTCUT.jump;
      const shy = b.botches && k.cut !== null && k.cut > lip - BOT.shy && k.cut < lip;
      // Flat out over the board, or the jump would not be cleared.
      const gas = !shy && (d > 0 || k.boost > 0 || target >= KART.maxSpeed || k.speed < target);
      race.input(k.id, { button: "a", down: gas });

      if (k.item === null) {
        b.holdLeft = between(BOT.hold);
      } else {
        b.holdLeft -= dt;
        if (b.holdLeft <= 0) {
          race.input(k.id, { button: "x", down: true });
        }
      }
    }
  };
}
