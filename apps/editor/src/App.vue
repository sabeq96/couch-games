<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowReactive } from "vue";
import { formatScene, readScene, withBuiltins } from "@couch/engine";
import type { ScriptEntry, SceneGame, SceneJson } from "@couch/engine";
import { sceneGames } from "@couch/games";
import type { Object3D } from "three";
import Inspector from "./components/Inspector.vue";
import SceneTree from "./components/SceneTree.vue";
import TopBar from "./components/TopBar.vue";
import Viewport from "./components/Viewport.vue";
import {
  History,
  addNode,
  duplicateNode,
  getNode,
  moveNode,
  removeNode,
  updateNode,
} from "./doc.ts";
import type { NodePath } from "./doc.ts";
import { writeField } from "./descriptors.ts";
import type { Field, FieldValue, Target } from "./descriptors.ts";
import { markSaved, savedScene } from "./saved.ts";
import { clearDraft, loadDraft, saveDraft } from "./draft.ts";
import type { Transform, TransformMode } from "./viewport.ts";

/** What the editor is working on. `doc` is always `history.current`, kept here so views react. */
interface EditorState {
  game: SceneGame;
  history: History;
  doc: SceneJson;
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
  const doc = draft?.scene ?? savedScene(game);
  savedText = formatScene(savedScene(game));
  return {
    game,
    history: new History(doc),
    doc,
    selected: null,
    dirty: formatScene(doc) !== savedText,
  };
}

const state = shallowReactive<EditorState>(openGame(sceneGames[0]));
const mode = ref<TransformMode>("translate");
const players = ref(2);

/** The document as an object tree for the tree and inspector (scripts are not run). */
const root = computed(() => readScene(state.doc));
const registry = computed(() => withBuiltins(state.game.scripts));

function exists(tree: Object3D, path: NodePath): boolean {
  try {
    getNode(tree, path);
    return true;
  } catch {
    return false;
  }
}

/** Shows a document from the history (after a push, undo or redo) and keeps it as the draft. */
function show(doc: SceneJson) {
  state.doc = doc;
  if (state.selected && !exists(readScene(doc), state.selected)) {
    state.selected = null;
  }
  state.dirty = formatScene(doc) !== savedText;
  saveDraft(state.game.id, doc);
}

/** Records an edit as one undo step and selects `select` (default: the current selection). */
function commit(doc: SceneJson, select: NodePath | null = state.selected) {
  if (JSON.stringify(doc) === JSON.stringify(state.doc)) {
    return;
  }
  state.history.push(doc);
  state.selected = select;
  show(doc);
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
  // A focused field commits its edit on blur, before the document is written.
  document.querySelector<HTMLElement>(":focus")?.blur();
  const { game, doc } = state;
  const text = formatScene(doc);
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
  markSaved(game.id, doc);
  clearDraft(game.id);
  state.dirty = false;
  notify("Saved");
}

// `History` isn't reactive; every change to it also sets `state.doc`, which these read.
const canUndo = computed(() => state.doc !== undefined && state.history.canUndo);
const canRedo = computed(() => state.doc !== undefined && state.history.canRedo);

function add(object: Object3D) {
  const placed = addNode(state.doc, state.selected, object);
  commit(placed.doc, placed.path);
}

function rename(path: NodePath, name: string) {
  commit(
    updateNode(state.doc, path, (node) => {
      node.name = name;
    }),
  );
}

function move(from: NodePath, toParent: NodePath | null) {
  try {
    const siblings = toParent === null ? root.value : getNode(root.value, toParent);
    const placed = moveNode(state.doc, from, toParent, siblings.children.length);
    commit(placed.doc, placed.path);
  } catch {
    // dropped onto itself or inside itself: nothing to do
  }
}

function setField(target: Target, field: Field, value: FieldValue) {
  if (state.selected) {
    commit(updateNode(state.doc, state.selected, (node) => writeField(node, target, field, value)));
  }
}

const TRANSFORM_FIELDS: Array<[keyof Transform, Field]> = [
  ["position", { key: "position", label: "position", kind: "vec3" }],
  ["rotation", { key: "rotation", label: "rotation", kind: "degrees" }],
  ["scale", { key: "scale", label: "scale", kind: "vec3" }],
];

/** The handles moved a node: commit its new position, rotation and scale as one step. */
function transform(path: NodePath, t: Transform) {
  commit(
    updateNode(state.doc, path, (node) => {
      for (const [key, field] of TRANSFORM_FIELDS) {
        writeField(node, "object", field, t[key]);
      }
    }),
  );
}

function setScripts(entries: Array<ScriptEntry>) {
  if (state.selected) {
    commit(
      updateNode(state.doc, state.selected, (node) => {
        if (entries.length > 0) {
          node.userData.scripts = entries;
        } else {
          delete node.userData.scripts;
        }
      }),
    );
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
    const placed = duplicateNode(state.doc, state.selected);
    commit(placed.doc, placed.path);
  } else if (key === "delete" && state.selected) {
    commit(removeNode(state.doc, state.selected), null);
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
    <div class="grid min-h-0 flex-1 grid-cols-[16rem_1fr_20rem]">
      <SceneTree
        :key="state.game.id"
        :root="root"
        :selected="state.selected"
        @select="(path) => (state.selected = path)"
        @rename="rename"
        @move="move"
        @add="add"
      />
      <Viewport
        :doc="state.doc"
        :scripts="state.game.scripts"
        :selected="state.selected"
        :mode="mode"
        @select="(path) => (state.selected = path)"
        @transform="transform"
      />
      <Inspector
        :root="root"
        :selected="state.selected"
        :registry="registry"
        @set="setField"
        @scripts="setScripts"
      />
    </div>
    <div v-if="toast" class="toast toast-end">
      <div class="alert" :class="toast.error ? 'alert-error' : 'alert-success'">
        {{ toast.text }}
      </div>
    </div>
  </div>
</template>
