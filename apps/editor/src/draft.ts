import { checkScripts, readScene, withBuiltins } from "@couch/engine";
import type { SceneJson, ScriptRegistry } from "@couch/engine";

/** A stored draft, or a dropped one: it no longer fits the game's scripts and was removed. */
export type Draft = { scene: SceneJson; dropped: false } | { scene: null; dropped: true };

function keyOf(gameId: string): string {
  return `couch-editor:${gameId}`;
}

/** The unsaved edits for a game, or `null` when there are none. */
export function loadDraft(gameId: string, scripts: ScriptRegistry): Draft | null {
  const text = localStorage.getItem(keyOf(gameId));
  if (text === null) {
    return null;
  }
  try {
    const json: unknown = JSON.parse(text);
    checkScripts(readScene(json), withBuiltins(scripts));
    // `readScene` accepted it, so it has an `object`.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    return { scene: json as SceneJson, dropped: false };
  } catch {
    clearDraft(gameId);
    return { scene: null, dropped: true };
  }
}

export function saveDraft(gameId: string, scene: SceneJson): void {
  localStorage.setItem(keyOf(gameId), JSON.stringify(scene));
}

export function clearDraft(gameId: string): void {
  localStorage.removeItem(keyOf(gameId));
}
