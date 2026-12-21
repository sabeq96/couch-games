<script setup lang="ts">
import { computed } from "vue";
import { resolveParams, withBuiltins } from "@couch/engine";
import type { ParamValue, SceneFile, SceneNode, ScriptRegistry, Vec3 } from "@couch/engine";
import { getNode } from "../doc.ts";
import type { NodePath } from "../doc.ts";

const props = defineProps<{
  scene: SceneFile;
  selected: NodePath | null;
  scripts: ScriptRegistry;
}>();
const emit = defineEmits<{ update: [patch: Partial<SceneNode>] }>();

const all = computed(() => withBuiltins(props.scripts));
const node = computed(() => (props.selected ? getNode(props.scene, props.selected) : null));

const transforms = [
  { key: "position", label: "Position", fallback: 0 },
  { key: "rotation", label: "Rotation", fallback: 0 },
  { key: "scale", label: "Scale", fallback: 1 },
] as const;
type TransformKey = (typeof transforms)[number]["key"];

type Field =
  | { key: string; kind: "number"; value: number }
  | { key: string; kind: "boolean"; value: boolean }
  | { key: string; kind: "color" | "text"; value: string }
  | { key: string; kind: "choice"; value: string; choice: ReadonlyArray<string> };

/** One field per param of the node's script, typed by the param's default. */
const fields = computed((): Array<Field> => {
  const cls = node.value?.script ? all.value[node.value.script] : undefined;
  if (!node.value || !cls) {
    return [];
  }
  const values = resolveParams(cls, node.value.params);
  return Object.entries(cls.params).map(([key, def]): Field => {
    const value = values[key];
    if (typeof def === "object") {
      return { key, kind: "choice", value: String(value), choice: def.choice };
    }
    if (typeof def === "number") {
      return { key, kind: "number", value: Number(value) };
    }
    if (typeof def === "boolean") {
      return { key, kind: "boolean", value: value === true };
    }
    return { key, kind: def.startsWith("#") ? "color" : "text", value: String(value) };
  });
});

/** The changed input's value, read the way its kind needs. */
function valueOf(e: Event, kind: Field["kind"] | "name"): ParamValue | undefined {
  const t = e.target;
  if (t === null || !("value" in t)) {
    return undefined;
  }
  if (kind === "boolean") {
    return "checked" in t && t.checked === true;
  }
  if (kind === "number") {
    const n = Number(t.value);
    return String(t.value).trim() === "" || Number.isNaN(n) ? undefined : n;
  }
  return String(t.value);
}

function setName(e: Event) {
  const name = String(valueOf(e, "text") ?? "").trim();
  if (name !== "") {
    emit("update", { name });
  }
}

function setAxis(key: TransformKey, fallback: number, axis: number, e: Event) {
  const v = valueOf(e, "number");
  if (node.value && typeof v === "number") {
    const vec: Vec3 = [...(node.value[key] ?? [fallback, fallback, fallback])];
    vec[axis] = v;
    emit("update", { [key]: vec });
  }
}

function setScript(e: Event) {
  const script = String(valueOf(e, "text") ?? "");
  // The old script's params don't fit the new one.
  emit("update", { script: script === "" ? undefined : script, params: undefined });
}

function setParam(field: Field, e: Event) {
  const v = valueOf(e, field.kind);
  if (node.value && v !== undefined) {
    emit("update", { params: { ...node.value.params, [field.key]: v } });
  }
}
</script>

<template>
  <aside class="overflow-auto border-l border-base-300 bg-base-200 p-3 text-sm">
    <h2 class="mb-2 text-xs font-semibold uppercase opacity-60">Inspector</h2>
    <p v-if="!node" class="opacity-60">Select a node.</p>
    <div v-else class="flex flex-col gap-2">
      <label class="flex items-center gap-2">
        <span class="w-14 shrink-0">Name</span>
        <input class="input input-sm flex-1" :value="node.name" aria-label="Name" @change="setName" />
      </label>
      <div v-for="t in transforms" :key="t.key" class="flex items-center gap-1">
        <span class="w-14 shrink-0">{{ t.label }}</span>
        <input
          v-for="(axis, i) in ['x', 'y', 'z']"
          :key="axis"
          type="number"
          step="0.1"
          class="input input-sm w-0 flex-1 px-1"
          :aria-label="`${t.label} ${axis}`"
          :value="(node[t.key] ?? [t.fallback, t.fallback, t.fallback])[i]"
          @change="setAxis(t.key, t.fallback, i, $event)"
        />
      </div>
      <label class="flex items-center gap-2">
        <span class="w-14 shrink-0">Script</span>
        <select class="select select-sm flex-1" :value="node.script ?? ''" aria-label="Script" @change="setScript">
          <option value="">(none)</option>
          <option v-for="name in Object.keys(all)" :key="name" :value="name">{{ name }}</option>
        </select>
      </label>
      <div v-if="fields.length" class="divider my-1 text-xs">params</div>
      <label v-for="f in fields" :key="f.key" class="flex items-center gap-2">
        <span class="w-20 shrink-0 truncate" :title="f.key">{{ f.key }}</span>
        <input
          v-if="f.kind === 'number'"
          type="number"
          step="0.1"
          class="input input-sm flex-1"
          :aria-label="f.key"
          :value="f.value"
          @change="setParam(f, $event)"
        />
        <input
          v-else-if="f.kind === 'boolean'"
          type="checkbox"
          class="checkbox checkbox-sm"
          :aria-label="f.key"
          :checked="f.value"
          @change="setParam(f, $event)"
        />
        <input
          v-else-if="f.kind === 'color'"
          type="color"
          class="h-8 flex-1 cursor-pointer"
          :aria-label="f.key"
          :value="f.value"
          @change="setParam(f, $event)"
        />
        <select
          v-else-if="f.kind === 'choice'"
          class="select select-sm flex-1"
          :aria-label="f.key"
          :value="f.value"
          @change="setParam(f, $event)"
        >
          <option v-for="c in f.choice" :key="c" :value="c">{{ c }}</option>
        </select>
        <input
          v-else
          class="input input-sm flex-1"
          :aria-label="f.key"
          :value="f.value"
          @change="setParam(f, $event)"
        />
      </label>
    </div>
  </aside>
</template>
