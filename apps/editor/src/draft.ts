import { parseScene } from "@couch/engine";
import type { SceneFile, ScriptRegistry } from "@couch/engine";

/** A stored draft, or a dropped one: it no longer fits the game's scripts and was removed. */
export type Draft = { scene: SceneFile; dropped: false } | { scene: null; dropped: true };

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
    return { scene: parseScene(JSON.parse(text), scripts), dropped: false };
  } catch {
    clearDraft(gameId);
    return { scene: null, dropped: true };
  }
}

export function saveDraft(gameId: string, scene: SceneFile): void {
  localStorage.setItem(keyOf(gameId), JSON.stringify(scene));
}

export function clearDraft(gameId: string): void {
  localStorage.removeItem(keyOf(gameId));
}
