<script setup lang="ts">
import type { Field, FieldValue, Triple } from "../descriptors.ts";

const props = defineProps<{ field: Field; value: FieldValue }>();
const emit = defineEmits<{ change: [value: FieldValue] }>();

const triple = (): Triple => (Array.isArray(props.value) ? [...props.value] : [0, 0, 0]);

/** The changed input's value, or `undefined` for an empty or invalid number. */
function read(
  e: Event,
  kind: "number" | "text" | "checked",
): number | string | boolean | undefined {
  const t = e.target;
  if (t === null || !("value" in t)) {
    return undefined;
  }
  if (kind === "checked") {
    return "checked" in t && t.checked === true;
  }
  if (kind === "number") {
    const n = Number(t.value);
    return String(t.value).trim() === "" || Number.isNaN(n) ? undefined : n;
  }
  return String(t.value);
}

function emitValue(e: Event, kind: "number" | "text" | "checked") {
  const v = read(e, kind);
  if (v !== undefined) {
    emit("change", v);
  }
}

function emitAxis(axis: number, e: Event) {
  const v = read(e, "number");
  if (typeof v === "number") {
    const next = triple();
    next[axis] = v;
    emit("change", next);
  }
}

const round = (v: number) => Math.round(v * 1000) / 1000;
</script>

<template>
  <div class="flex items-center gap-1">
    <span class="w-20 shrink-0 truncate" :title="field.key">{{ field.label }}</span>
    <template v-if="field.kind === 'vec3' || (field.kind === 'degrees' && Array.isArray(value))">
      <input
        v-for="(axis, i) in ['x', 'y', 'z']"
        :key="axis"
        type="number"
        step="0.1"
        class="input input-sm w-0 flex-1 px-1"
        :aria-label="`${field.label} ${axis}`"
        :value="round(triple()[i])"
        @change="emitAxis(i, $event)"
      />
    </template>
    <input
      v-else-if="field.kind === 'number' || field.kind === 'degrees'"
      type="number"
      step="0.1"
      class="input input-sm flex-1"
      :aria-label="field.label"
      :value="typeof value === 'number' ? round(value) : value"
      @change="emitValue($event, 'number')"
    />
    <input
      v-else-if="field.kind === 'boolean'"
      type="checkbox"
      class="checkbox checkbox-sm"
      :aria-label="field.label"
      :checked="value === true"
      @change="emitValue($event, 'checked')"
    />
    <input
      v-else-if="field.kind === 'color'"
      type="color"
      class="h-8 flex-1 cursor-pointer"
      :aria-label="field.label"
      :value="value"
      @change="emitValue($event, 'text')"
    />
    <select
      v-else-if="field.kind === 'choice'"
      class="select select-sm flex-1"
      :aria-label="field.label"
      :value="value"
      @change="emitValue($event, 'text')"
    >
      <option v-for="o in field.options" :key="o" :value="o">{{ o }}</option>
    </select>
    <input
      v-else
      class="input input-sm flex-1"
      :aria-label="field.label"
      :value="value"
      @change="emitValue($event, 'text')"
    />
  </div>
</template>
