// The contract every game meets, and the one runner behind it. A game says what it is and how to set
// up a match; loading, bots, the frame loop and the end of a match happen here.
import type { FreeCamera, createFreeCamera } from "./freeCamera.ts";
import type { Picked, PreviewChoice } from "./preview.ts";
import { whenLoaded } from "./stl.ts";
import type { GameDefinition, GameInstance, GameResult } from "./types.ts";

export const MAX_DT = 1 / 20; // s of real time; a stalled tab resumes without a huge step

/** Someone in a match, a person or a bot. */
export interface Entrant {
  id: string;
  name: string;
  color: string;
}

/** What a match is set up with. */
export interface Stage {
  container: HTMLElement;
  /** Everyone in the match, people first. */
  entrants: Array<Entrant>;
  /** Which of them the game's bots play. */
  botIds: Array<string>;
  /** The settings asked for; left out, the game picks its own. */
  picked?: Picked;
  /** Look with this camera instead of the players' one. */
  camera?: FreeCamera;
  /** Whether to show what players read: names, points, bars. */
  hud: boolean;
  /** Plays an effect of the game's `sound.ts` by its name; null is silence. */
  play: (effect: string | null) => void;
}

/** A match under way, drawn in its stage. */
export interface Match {
  input(playerId: string, data: unknown): void;
  /** Moves on by `dt` real seconds, bots included, and draws. False once it is over. */
  update(dt: number): boolean;
  result(): GameResult;
  dispose(): void;
}

export interface GameSpec extends Omit<GameDefinition, "create"> {
  /** `fillTo` = bots take the free places up to this many. */
  config: { fillTo: number };
  /** What has to be there before a match can be drawn. */
  load?: () => Promise<void>;
  botPlayers(count: number, taken: ReadonlyArray<string>): Array<Entrant>;
  /** What can be picked about a match's setting. */
  choices: Array<PreviewChoice>;
  /** Where the free camera starts. */
  view: Parameters<typeof createFreeCamera>[1];
  createMatch(stage: Stage): Match;
}

export type Game = GameSpec & GameDefinition;

/** Calls `frame` with the seconds since the last one until it returns false. Gives back a stop. */
function frames(frame: (dt: number) => boolean): () => void {
  let id = 0;
  let last: number | null = null;
  const loop = (now: number) => {
    id = requestAnimationFrame(loop);
    const dt = last === null ? 0 : Math.min((now - last) / 1000, MAX_DT);
    last = now;
    if (!frame(dt)) {
      cancelAnimationFrame(id);
    }
  };
  id = requestAnimationFrame(loop);
  return () => cancelAnimationFrame(id);
}

export function defineGame(spec: GameSpec): Game {
  return {
    ...spec,
    create(ctx): GameInstance {
      const start = () => {
        const bots = spec.botPlayers(
          Math.max(0, spec.config.fillTo - ctx.players.length),
          ctx.players.flatMap((p) => [p.color, p.name]),
        );
        const match = spec.createMatch({
          container: ctx.container,
          entrants: [...ctx.players, ...bots],
          botIds: bots.map((b) => b.id),
          hud: true,
          play: (effect) => effect !== null && ctx.play?.(effect),
        });
        const stop = frames((dt) => {
          if (match.update(dt)) {
            return true;
          }
          // With names for the bots, which the launcher does not know.
          const scores = match
            .result()
            .scores.map((s) => ({ ...s, name: bots.find((b) => b.id === s.playerId)?.name }));
          ctx.end({ scores });
          return false;
        });
        return {
          input: (playerId: string, data: unknown) => match.input(playerId, data),
          stop() {
            stop();
            match.dispose();
          },
        };
      };
      if (!spec.load) {
        return start();
      }
      const game = whenLoaded(spec.load(), start);
      return {
        input(playerId, data) {
          game.made?.input(playerId, data);
        },
        stop() {
          game.stop((made) => made.stop());
        },
      };
    },
  };
}
