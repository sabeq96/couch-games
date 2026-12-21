<script setup lang="ts">
import { computed, ref } from "vue";
import { resolveParams, scriptEntry } from "@couch/engine";
import type { ParamValue, ScriptClass, ScriptEntry, ScriptRegistry } from "@couch/engine";
import { paramFields } from "../descriptors.ts";
import type { FieldValue } from "../descriptors.ts";
import FieldInput from "./FieldInput.vue";

const props = defineProps<{
  entries: Array<ScriptEntry>;
  /** The game's scripts plus the built-ins. */
  registry: ScriptRegistry;
}>();
const emit = defineEmits<{ change: [entries: Array<ScriptEntry>] }>();

const rows = computed(() =>
  props.entries.map((entry) => {
    // An entry whose type isn't registered stays listed so it can be moved or removed.
    const cls: ScriptClass | undefined = props.registry[entry.type];
    return {
      entry,
      unknown: cls === undefined,
      fields: paramFields(cls),
      values: cls === undefined ? {} : resolveParams(cls, entry.params),
    };
  }),
);
const available = computed(() => Object.keys(props.registry));
const chosen = ref("");

function add(e: Event) {
  const type = e.target !== null && "value" in e.target ? String(e.target.value) : "";
  if (type !== "") {
    emit("change", [...props.entries, { type }]);
  }
  chosen.value = "";
}

function remove(index: number) {
  emit(
    "change",
    props.entries.filter((_, i) => i !== index),
  );
}

function move(index: number, by: number) {
  const next = [...props.entries];
  const [entry] = next.splice(index, 1);
  next.splice(index + by, 0, entry);
  emit("change", next);
}

/** Stores only the params that differ from the script's defaults. */
function setParam(index: number, key: string, value: FieldValue) {
  const { entry, values } = rows.value[index];
  // A param field's value is never a triple.
  const next = scriptEntry(entry.type, props.registry[entry.type], {
    ...values,
    [key]: value as ParamValue,
  });
  emit(
    "change",
    props.entries.map((e, i) => (i === index ? next : e)),
  );
}
</script>

<template>
  <section class="flex flex-col gap-2">
    <h3 class="text-xs font-semibold uppercase opacity-60">Scripts</h3>
    <p v-if="rows.length === 0" class="opacity-60">No scripts.</p>
    <div
      v-for="(row, i) in rows"
      :key="i"
      class="rounded-box border border-base-300 p-2"
      :data-script="row.entry.type"
    >
      <div class="mb-1 flex items-center gap-1">
        <span class="flex-1 font-semibold">{{ row.entry.type }}</span>
        <span v-if="row.unknown" class="badge badge-error badge-sm">unknown</span>
        <button
          class="btn btn-ghost btn-xs"
          :disabled="i === 0"
          aria-label="Move up"
          @click="move(i, -1)"
        >
          ↑
        </button>
        <button
          class="btn btn-ghost btn-xs"
          :disabled="i === rows.length - 1"
          aria-label="Move down"
          @click="move(i, 1)"
        >
          ↓
        </button>
        <button class="btn btn-ghost btn-xs" aria-label="Remove script" @click="remove(i)">
          ✕
        </button>
      </div>
      <div class="flex flex-col gap-1">
        <FieldInput
          v-for="f in row.fields"
          :key="f.key"
          :field="f"
          :value="row.values[f.key]"
          @change="setParam(i, f.key, $event)"
        />
      </div>
    </div>
    <select class="select select-sm" :value="chosen" aria-label="Add script" @change="add">
      <option value="">+ Add script…</option>
      <option v-for="name in available" :key="name" :value="name">{{ name }}</option>
    </select>
  </section>
</template>
