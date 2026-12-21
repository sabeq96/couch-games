import { mount, readScene } from "@couch/engine";
import type {
  Mounted,
  MountOptions,
  ScriptRegistry,
  SceneJson,
  System,
  World,
} from "@couch/engine";
import type {
  ControllerLayout,
  GameContext,
  GameDefinition,
  GameInstance,
  GameResult,
  Player,
} from "./contract.ts";
import { couchInput, phoneSource } from "./layouts.ts";

/** The couch's side of a running game: who plays, and how it ends. */
export class Couch {
  readonly players: ReadonlyArray<Player>;
  readonly #end: (result: GameResult) => void;
  #ended = false;

  constructor(players: ReadonlyArray<Player>, end: (result: GameResult) => void) {
    this.players = players;
    this.#end = end;
  }

  /** Ends the game; only the first call counts. */
  end(result: GameResult): void {
    if (!this.#ended) {
      this.#ended = true;
      this.#end(result);
    }
  }
}

export function couch(world: World): Couch {
  return world.service(Couch);
}

export interface CouchGameOptions {
  id: string;
  name: string;
  minPlayers: number;
  maxPlayers: number;
  controller: ControllerLayout;
  /** Names the input owner of a player; default is the player's id. */
  owner?: (player: Player, position: number) => string;
  /** The scene as imported from JSON (Three.js's format); `defineCouchGame` checks it. */
  scene: unknown;
  scripts: ScriptRegistry;
  systems: Array<System>;
  /** Longest frame `dt` in seconds; a stalled tab resumes without a huge step. */
  maxDt: number;
  /** Longest system substep in seconds (see `WorldOptions.maxStep`). */
  maxStep?: number;
  render?: MountOptions["render"];
}

/** A game made of a scene, its scripts and systems, played from phones. */
export interface SceneGame extends GameDefinition {
  scene: SceneJson;
  scripts: ScriptRegistry;
  systems: Array<System>;
  /** Runs `scene` instead of the game's own; `create(ctx)` is `play(ctx, this.scene)`. */
  play(ctx: GameContext, scene: SceneJson): GameInstance;
}

/**
 * Wraps a scene, scripts and systems into a `GameDefinition` on the engine's `mount`. Throws
 * for a scene that is not Three.js JSON; one naming an unknown script throws from `play`.
 * `mountFn` is for tests.
 */
export function defineCouchGame(
  opts: CouchGameOptions,
  mountFn: (container: HTMLElement, options: MountOptions) => Mounted = mount,
): SceneGame {
  readScene(opts.scene); // not Three.js JSON throws here
  const owner = opts.owner ?? ((player: Player) => player.id);
  const game: SceneGame = {
    id: opts.id,
    name: opts.name,
    minPlayers: opts.minPlayers,
    maxPlayers: opts.maxPlayers,
    controller: opts.controller,
    // `readScene` above accepted it, so it has an `object`.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    scene: opts.scene as SceneJson,
    scripts: opts.scripts,
    systems: opts.systems,
    create: (ctx) => game.play(ctx, game.scene),
    play(ctx, scene) {
      const mounted = mountFn(ctx.container, {
        scene,
        scripts: opts.scripts,
        systems: opts.systems,
        maxDt: opts.maxDt,
        maxStep: opts.maxStep,
        render: opts.render,
        input: couchInput(opts.controller, ctx.players, owner),
        services: [new Couch(ctx.players, (result) => ctx.end(result))],
      });
      return {
        input: (playerId, data) => mounted.send(phoneSource(playerId), data),
        stop: () => mounted.stop(),
      };
    },
  };
  return game;
}
