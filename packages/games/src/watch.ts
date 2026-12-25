// A game's whole world with bots playing in it, drawn by the game's own code, to look around in.
import { createFreeCamera } from "./freeCamera.ts";
import type { Game } from "./game.ts";
import { VIEW, VIEW_CHOICE } from "./preview.ts";
import type { GamePreview, Picked, PreviewScene } from "./preview.ts";
import { whenLoaded } from "./stl.ts";

export type { GamePreview, Picked, PreviewChoice, PreviewScene } from "./preview.ts";

function start(game: Game, container: HTMLElement, picked: Picked): PreviewScene {
  // Every seat taken, so there is as much going on as there can be.
  const bots = game.botPlayers(Math.max(game.maxPlayers, game.config.fillTo), []);
  const camera = picked.view === VIEW.game ? undefined : createFreeCamera(container, game.view);
  const match = game.createMatch({
    container,
    entrants: bots,
    botIds: bots.map((b) => b.id),
    picked,
    camera,
    hud: false,
    play: () => undefined,
  });
  return {
    update(dt) {
      camera?.update();
      return match.update(dt);
    },
    dispose() {
      camera?.dispose();
      match.dispose();
    },
  };
}

export function watchGame(game: Game): GamePreview {
  return {
    id: game.id,
    name: game.name,
    choices: () => [...game.choices, VIEW_CHOICE],
    create(container, picked) {
      if (!game.load) {
        return start(game, container, picked);
      }
      const scene = whenLoaded(game.load(), () => start(game, container, picked));
      return {
        update: (dt) => scene.made?.update(dt) ?? true,
        dispose: () => scene.stop((made) => made.dispose()),
      };
    },
  };
}
