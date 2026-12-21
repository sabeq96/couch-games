<script setup lang="ts">
import { computed } from "vue";
import { entriesOf } from "@couch/engine";
import type { ScriptEntry, ScriptRegistry } from "@couch/engine";
import type { Object3D } from "three";
import { getNode } from "../doc.ts";
import type { NodePath } from "../doc.ts";
import { fieldsFor, materialOf, readField, sharedCount, targetOf } from "../descriptors.ts";
import type { Field, FieldValue, Target } from "../descriptors.ts";
import FieldInput from "./FieldInput.vue";
import ScriptsPanel from "./ScriptsPanel.vue";

const props = defineProps<{
  /** The parsed document. */
  root: Object3D;
  selected: NodePath | null;
  /** The game's scripts plus the built-ins. */
  registry: ScriptRegistry;
}>();
const emit = defineEmits<{
  set: [target: Target, field: Field, value: FieldValue];
  scripts: [entries: Array<ScriptEntry>];
}>();

const node = computed(() => {
  try {
    return props.selected ? getNode(props.root, props.selected) : null;
  } catch {
    return null;
  }
});

/** The selected node's groups with each field's current value and the target's type. */
const groups = computed(() =>
  node.value
    ? fieldsFor(node.value).map((g) => {
        const owner = node.value && targetOf(node.value, g.target);
        const type = g.target === "object" ? "" : (owner?.type ?? "");
        const material = node.value && materialOf(node.value);
        const shared = g.target === "material" && material ? sharedCount(props.root, material) : 0;
        return {
          ...g,
          type,
          shared,
          values: g.fields.map((f) => node.value && readField(node.value, g.target, f)),
        };
      })
    : [],
);
</script>

<template>
  <aside class="overflow-auto border-l border-base-300 bg-base-200 p-3 text-sm">
    <h2 class="mb-2 text-xs font-semibold uppercase opacity-60">Inspector</h2>
    <p v-if="!node" class="opacity-60">Select an object.</p>
    <div v-else class="flex flex-col gap-2">
      <p class="text-xs opacity-60">{{ node.type }}</p>
      <template v-for="g in groups" :key="g.group">
        <div class="divider my-1 text-xs">
          {{ g.group }}<template v-if="g.type"> · {{ g.type }}</template>
        </div>
        <p v-if="g.shared > 1" class="text-xs text-warning">shared by {{ g.shared }} objects</p>
        <FieldInput
          v-for="(f, i) in g.fields"
          :key="f.key"
          :field="f"
          :value="g.values[i] ?? ''"
          @change="emit('set', g.target, f, $event)"
        />
      </template>
      <div class="divider my-1" />
      <ScriptsPanel
        :entries="entriesOf(node)"
        :registry="registry"
        @change="emit('scripts', $event)"
      />
    </div>
  </aside>
</template>
