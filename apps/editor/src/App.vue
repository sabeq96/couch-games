<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowReactive } from "vue";
import { formatScene, parseScene } from "@couch/engine";
import type { SceneFile, SceneGame, SceneNode } from "@couch/engine";
import { sceneGames } from "@couch/games";
import Inspector from "./components/Inspector.vue";
import SceneTree from "./components/SceneTree.vue";
import TopBar from "./components/TopBar.vue";
import Viewport from "./components/Viewport.vue";
import { History, addNode, duplicateNode, getNode, moveNode, removeNode, updateNode } from "./doc.ts";
import type { NodePath } from "./doc.ts";
import { clearDraft, loadDraft, saveDraft } from "./draft.ts";
import type { TransformMode } from "./viewport.ts";

/** What the editor is working on. `scene` is always `history.current`, kept here so views react. */
interface EditorState {
  game: SceneGame;
  history: History;
  scene: SceneFile;
  selected: NodePath | null;
  dirty: boolean;
}

const toast = ref<{ text: string; error: boolean } | null>(null);
let toastTimer = 0;
function notify(text: string, error = false) {
  toast.value = { text, error };
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (toast.value = null), 5000);
}

/** The scene file's text as last saved, to tell whether there are unsaved edits. */
let savedText = "";

function openGame(game: SceneGame): EditorState {
  const draft = loadDraft(game.id, game.scripts);
  if (draft?.dropped) {
    notify(`Dropped the unsaved edits to ${game.name}: they no longer fit its scripts.`, true);
  }
  const scene = draft?.scene ?? game.scene;
  savedText = formatScene(game.scene, game.scripts);
  return {
    game,
    history: new History(scene),
    scene,
    selected: null,
    dirty: formatScene(scene, game.scripts) !== savedText,
  };
}

const state = shallowReactive<EditorState>(openGame(sceneGames[0]));
const mode = ref<TransformMode>("translate");
const players = ref(2);

function exists(scene: SceneFile, path: NodePath): boolean {
  try {
    getNode(scene, path);
    return true;
  } catch {
    return false;
  }
}

/** Shows a scene from the history (after a push, undo or redo) and keeps it as the draft. */
function show(scene: SceneFile) {
  state.scene = scene;
  if (state.selected && !exists(scene, state.selected)) {
    state.selected = null;
  }
  state.dirty = formatScene(scene, state.game.scripts) !== savedText;
  saveDraft(state.game.id, scene);
}

/** Records an edit as one undo step and selects `select` (default: the current selection). */
function commit(scene: SceneFile, select: NodePath | null = state.selected) {
  if (JSON.stringify(scene) === JSON.stringify(state.scene)) {
    return;
  }
  state.history.push(scene);
  state.selected = select;
  show(scene);
}

function undo() {
  show(state.history.undo());
}
function redo() {
  show(state.history.redo());
}

function pickGame(id: string) {
  const game = sceneGames.find((g) => g.id === id);
  if (game) {
    Object.assign(state, openGame(game));
  }
}

async function save() {
  // A focused field commits its edit on blur, before the scene is written.
  document.querySelector<HTMLElement>(":focus")?.blur();
  const { game, scene } = state;
  let text: string;
  try {
    text = formatScene(parseScene(scene, game.scripts), game.scripts);
  } catch (error) {
    notify(`Not saved: ${String(error)}`, true);
    return;
  }
  const res = await fetch("/__editor/save", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ game: game.id, text }),
  });
  if (!res.ok) {
    notify(`Not saved: ${res.status} ${await res.text()}`, true);
    return;
  }
  savedText = text;
  clearDraft(game.id);
  state.dirty = false;
  notify("Saved");
}

// `History` isn't reactive; every change to it also sets `state.scene`, which these read.
const canUndo = computed(() => state.scene !== undefined && state.history.canUndo);
const canRedo = computed(() => state.scene !== undefined && state.history.canRedo);

function add(script: string | null) {
  const node: SceneNode = script === null ? { name: "Node" } : { name: script, script };
  const placed = addNode(state.scene, state.selected, node);
  commit(placed.scene, placed.path);
}

function rename(path: NodePath, name: string) {
  commit(updateNode(state.scene, path, { name }));
}

function move(from: NodePath, toParent: NodePath | null) {
  try {
    const siblings = toParent === null ? state.scene.nodes : getNode(state.scene, toParent).children;
    const placed = moveNode(state.scene, from, toParent, siblings?.length ?? 0);
    commit(placed.scene, placed.path);
  } catch {
    // dropped onto itself or inside itself: nothing to do
  }
}

function update(patch: Partial<SceneNode>) {
  if (state.selected) {
    commit(updateNode(state.scene, state.selected, patch));
  }
}

function isTyping(target: EventTarget | null): boolean {
  return (
    target !== null &&
    "tagName" in target &&
    ["INPUT", "SELECT", "TEXTAREA"].includes(String(target.tagName))
  );
}

function onKey(e: KeyboardEvent) {
  const ctrl = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();
  if (ctrl && key === "s") {
    e.preventDefault();
    void save();
    return;
  }
  if (isTyping(e.target)) {
    return;
  }
  if (ctrl && key === "z") {
    e.preventDefault();
    if (e.shiftKey) {
      redo();
    } else {
      undo();
    }
  } else if (ctrl && key === "d" && state.selected) {
    e.preventDefault();
    const placed = duplicateNode(state.scene, state.selected);
    commit(placed.scene, placed.path);
  } else if (key === "delete" && state.selected) {
    commit(removeNode(state.scene, state.selected), null);
  } else if (!ctrl && key === "w") {
    mode.value = "translate";
  } else if (!ctrl && key === "e") {
    mode.value = "rotate";
  } else if (!ctrl && key === "r") {
    mode.value = "scale";
  }
}

onMounted(() => window.addEventListener("keydown", onKey));
onUnmounted(() => window.removeEventListener("keydown", onKey));
</script>

<template>
  <div class="flex h-screen flex-col">
    <TopBar
      v-model:players="players"
      :games="sceneGames"
      :game-id="state.game.id"
      :can-undo="canUndo"
      :can-redo="canRedo"
      :dirty="state.dirty"
      @pick-game="pickGame"
      @undo="undo"
      @redo="redo"
      @save="save"
    />
    <div class="grid min-h-0 flex-1 grid-cols-[16rem_1fr_18rem]">
      <SceneTree
        :key="state.game.id"
        :scene="state.scene"
        :selected="state.selected"
        :scripts="state.game.scripts"
        @select="(path) => (state.selected = path)"
        @rename="rename"
        @move="move"
        @add="add"
      />
      <Viewport
        :scene="state.scene"
        :scripts="state.game.scripts"
        :selected="state.selected"
        :mode="mode"
        @select="(path) => (state.selected = path)"
        @transform="(path, t) => commit(updateNode(state.scene, path, t))"
      />
      <Inspector
        :scene="state.scene"
        :selected="state.selected"
        :scripts="state.game.scripts"
        @update="update"
      />
    </div>
    <div v-if="toast" class="toast toast-end">
      <div class="alert" :class="toast.error ? 'alert-error' : 'alert-success'">{{ toast.text }}</div>
    </div>
  </div>
</template>
