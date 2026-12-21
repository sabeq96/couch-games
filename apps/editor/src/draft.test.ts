import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { Script } from "@couch/engine";
import { writeScene } from "@couch/engine";
import type { SceneJson, ScriptRegistry } from "@couch/engine";
import { Group, Scene } from "three";
import { clearDraft, loadDraft, saveDraft } from "./draft.ts";

class Paddle extends Script {
  static params = { speed: 1 };
}
const scripts: ScriptRegistry = { Paddle };

const scene: SceneJson = (() => {
  const root = new Scene();
  const node = new Group();
  node.name = "Left";
  node.userData.scripts = [{ type: "Paddle", params: { speed: 2 } }];
  root.add(node);
  return writeScene(root);
})();

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

let storage = memoryStorage();
beforeEach(() => {
  storage = memoryStorage();
  vi.stubGlobal("localStorage", storage);
});

describe("drafts", () => {
  it("has no draft until one is saved", () => {
    expect(loadDraft("pong", scripts)).toBeNull();
  });

  it("saves under couch-editor:<gameId> and loads it back", () => {
    saveDraft("pong", scene);
    expect(storage.getItem("couch-editor:pong")).not.toBeNull();
    expect(loadDraft("pong", scripts)).toEqual({ scene, dropped: false });
    expect(loadDraft("kart", scripts)).toBeNull();
  });

  it("clears a draft", () => {
    saveDraft("pong", scene);
    clearDraft("pong");
    expect(loadDraft("pong", scripts)).toBeNull();
  });

  it("drops a draft whose scripts changed and clears the key", () => {
    saveDraft("pong", scene);
    expect(loadDraft("pong", {})).toEqual({ scene: null, dropped: true });
    expect(storage.getItem("couch-editor:pong")).toBeNull();
  });

  it("drops a draft that is not JSON", () => {
    storage.setItem("couch-editor:pong", "{");
    expect(loadDraft("pong", scripts)).toEqual({ scene: null, dropped: true });
    expect(storage.getItem("couch-editor:pong")).toBeNull();
  });
});
