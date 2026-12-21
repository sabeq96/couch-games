<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from "vue";
import { builtinScripts } from "@couch/engine";
import type { SceneFile, SceneNode, ScriptRegistry } from "@couch/engine";
import type { NodePath } from "../doc.ts";

const props = defineProps<{
  scene: SceneFile;
  selected: NodePath | null;
  scripts: ScriptRegistry;
}>();
const emit = defineEmits<{
  select: [path: NodePath | null];
  rename: [path: NodePath, name: string];
  move: [from: NodePath, toParent: NodePath | null];
  add: [script: string | null];
}>();

interface Row {
  node: SceneNode;
  path: NodePath;
  key: string;
  depth: number;
}

const keyOf = (path: NodePath) => path.join("/");

// Top-level nodes start open, everything below them closed.
const expanded = ref(new Set(props.scene.nodes.map((_, i) => keyOf([i]))));

function toggle(key: string) {
  const next = new Set(expanded.value);
  if (!next.delete(key)) {
    next.add(key);
  }
  expanded.value = next;
}

// Open the ancestors of a node selected elsewhere (e.g. in the 3D view).
watch(
  () => props.selected,
  (path) => {
    if (path) {
      const next = new Set(expanded.value);
      path.slice(0, -1).forEach((_, i) => next.add(keyOf(path.slice(0, i + 1))));
      expanded.value = next;
    }
  },
);

const rows = computed(() => {
  const out: Array<Row> = [];
  const walk = (nodes: Array<SceneNode>, parent: NodePath) => {
    nodes.forEach((node, i) => {
      const path = [...parent, i];
      const key = keyOf(path);
      out.push({ node, path, key, depth: parent.length });
      if (expanded.value.has(key)) {
        walk(node.children ?? [], path);
      }
    });
  };
  walk(props.scene.nodes, []);
  return out;
});

const selectedKey = computed(() => (props.selected ? keyOf(props.selected) : null));

const renaming = ref<string | null>(null);
function finishRename(row: Row, e: Event) {
  if (renaming.value !== row.key) {
    return;
  }
  renaming.value = null;
  const name = e.target !== null && "value" in e.target ? String(e.target.value).trim() : "";
  if (name !== "" && name !== row.node.name) {
    emit("rename", row.path, name);
  }
}
const vFocus = { mounted: (el: HTMLInputElement) => el.select() };

const dragging = ref<NodePath | null>(null);
function drop(toParent: NodePath | null) {
  if (dragging.value) {
    emit("move", dragging.value, toParent);
  }
  dragging.value = null;
}

const menu = useTemplateRef<HTMLDetailsElement>("menu");
const choices = computed(() => [
  ...Object.keys(builtinScripts),
  ...Object.keys(props.scripts),
]);
function add(script: string | null) {
  if (menu.value) {
    menu.value.open = false;
  }
  emit("add", script);
}
</script>

<template>
  <aside class="flex min-h-0 flex-col border-r border-base-300 bg-base-200">
    <h2 class="px-3 pt-2 text-xs font-semibold uppercase opacity-60">Scene</h2>
    <ul
      class="min-h-0 flex-1 overflow-auto py-1 text-sm"
      @click.self="emit('select', null)"
      @dragover.prevent
      @drop.prevent="drop(null)"
    >
      <li
        v-for="row in rows"
        :key="row.key"
        :data-path="row.key"
        draggable="true"
        class="flex cursor-pointer items-center gap-1 py-0.5 pr-2 hover:bg-base-300"
        :class="{ 'bg-primary text-primary-content hover:bg-primary': row.key === selectedKey }"
        :style="{ paddingLeft: `${0.5 + row.depth * 0.9}rem` }"
        @click="emit('select', row.path)"
        @dblclick="renaming = row.key"
        @dragstart="dragging = row.path"
        @dragover.prevent
        @drop.prevent.stop="drop(row.path)"
      >
        <button
          class="w-4 shrink-0 text-xs opacity-70"
          :class="{ invisible: !row.node.children?.length }"
          :aria-label="expanded.has(row.key) ? 'Collapse' : 'Expand'"
          @click.stop="toggle(row.key)"
        >
          {{ expanded.has(row.key) ? "▾" : "▸" }}
        </button>
        <input
          v-if="renaming === row.key"
          v-focus
          class="input input-xs flex-1 text-base-content"
          :value="row.node.name"
          @click.stop
          @keydown.enter="finishRename(row, $event)"
          @keydown.escape="renaming = null"
          @blur="finishRename(row, $event)"
        />
        <span v-else class="truncate">{{ row.node.name }}</span>
        <span v-if="row.node.script && renaming !== row.key" class="ml-auto shrink-0 text-xs opacity-50">
          {{ row.node.script }}
        </span>
      </li>
    </ul>
    <details ref="menu" class="dropdown dropdown-top m-2">
      <summary class="btn btn-sm btn-block">+ Add node</summary>
      <ul class="menu dropdown-content z-10 max-h-80 w-56 flex-nowrap overflow-auto rounded-box bg-base-100 shadow">
        <li><a @click="add(null)">Empty</a></li>
        <li v-for="name in choices" :key="name"><a @click="add(name)">{{ name }}</a></li>
      </ul>
    </details>
  </aside>
</template>
