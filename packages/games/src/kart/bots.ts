import { PLAYER_COLORS, NO_COLOR } from "../colors.ts";
import { KART } from "./kart.ts";
import type { Race } from "./race.ts";
import { progress } from "./race.ts";
import { PADS, alongDelta, angleDelta, offset } from "./track.ts";

const NAMES = ["Bolt", "Turbo", "Piston", "Diesel", "Nitro", "Sparky", "Rusty", "Clutch", "Gizmo"];

const BOT = {
  /** Own pace of the slowest and the fastest bot, as a fraction of maxSpeed. */
  pace: [0.8, 0.98] as const,
  /** Never slower than this, so an unhindered bot always clears the jump. */
  minPace: 0.75,
  /** Pace lost or gained at `gap` m or more ahead of or behind the player it races. */
  rubber: { gap: 40, pace: 0.14 },
  /** m ahead it steers for, and tilt per rad off that aim. */
  look: 10,
  steer: 3,
  /** Every `change` s (from, to) it picks a new line within `lane` m of the centre. */
  lane: 4.5,
  change: [2, 4] as const,
  /** It goes for a boost pad within `padSight` m this often. */
  padSight: 70,
  padChance: 0.5,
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

      const aim = offset(k.along + BOT.look, b.lane).pos;
      const off = angleDelta(k.heading, Math.atan2(aim.y - k.pos.y, aim.x - k.pos.x));
      race.input(k.id, { tilt: off * BOT.steer });

      const { gap, pace } = BOT.rubber;
      const lead = Math.max(-1, Math.min(1, (progress(k) - progress(b.rival)) / gap));
      const target = Math.max(BOT.minPace, b.pace - lead * pace) * KART.maxSpeed;
      const gas = k.boost > 0 || target >= KART.maxSpeed || k.speed < target;
      race.input(k.id, { button: "gas", down: gas });

      if (k.item === null) {
        b.holdLeft = between(BOT.hold);
      } else {
        b.holdLeft -= dt;
        if (b.holdLeft <= 0) {
          race.input(k.id, { button: "item", down: true });
        }
      }
    }
  };
}
