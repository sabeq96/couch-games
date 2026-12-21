import type { SceneJson } from "@couch/engine";
import type { SceneGame } from "@couch/games";

// What each game's scene file holds after this session's saves. The imported JSON is not
// reloaded after a save (the dev server skips that hot update, which would reset the editor).
const savedDocs = new Map<string, SceneJson>();

/** The game's scene as last saved: this session's save if there was one, else the imported file. */
export function savedScene(game: SceneGame): SceneJson {
  return savedDocs.get(game.id) ?? game.scene;
}

export function markSaved(gameId: string, doc: SceneJson): void {
  savedDocs.set(gameId, doc);
}
