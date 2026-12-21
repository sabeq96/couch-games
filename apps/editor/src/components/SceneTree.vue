<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { entriesOf } from "@couch/engine";
import type { Object3D } from "three";
import type { NodePath } from "../doc.ts";
import AddMenu from "./AddMenu.vue";

const props = defineProps<{
  /** The parsed document. */
  root: Object3D;
  selected: NodePath | null;
}>();
const emit = defineEmits<{
  select: [path: NodePath | null];
  rename: [path: NodePath, name: string];
  move: [from: NodePath, toParent: NodePath | null];
  add: [object: Object3D];
}>();

interface Row {
  node: Object3D;
  path: NodePath;
  key: string;
  depth: number;
}

const keyOf = (path: NodePath) => path.join("/");

// Top-level nodes start open, everything below them closed.
const expanded = ref(new Set(props.root.children.map((_, i) => keyOf([i]))));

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
  const walk = (nodes: Array<Object3D>, parent: NodePath) => {
    nodes.forEach((node, i) => {
      const path = [...parent, i];
      const key = keyOf(path);
      out.push({ node, path, key, depth: parent.length });
      if (expanded.value.has(key)) {
        walk(node.children, path);
      }
    });
  };
  walk(props.root.children, []);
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

const scriptNames = (node: Object3D) =>
  entriesOf(node)
    .map((e) => e.type)
    .join(", ");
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
          :class="{ invisible: !row.node.children.length }"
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
        <span
          v-if="scriptNames(row.node) && renaming !== row.key"
          class="ml-auto shrink-0 truncate text-xs opacity-50"
        >
          {{ scriptNames(row.node) }}
        </span>
      </li>
    </ul>
    <AddMenu @add="emit('add', $event)" />
  </aside>
</template>
