<script setup lang="ts">
import { onMounted, onUnmounted, ref, useTemplateRef, watch } from "vue";
import { initPhysics } from "@couch/engine";
import type { SceneJson, ScriptRegistry } from "@couch/engine";
import { loadError, messageOf } from "../doc.ts";
import type { NodePath } from "../doc.ts";
import { Viewport } from "../viewport.ts";
import type { Transform, TransformMode } from "../viewport.ts";

const props = defineProps<{
  doc: SceneJson;
  scripts: ScriptRegistry;
  selected: NodePath | null;
  mode: TransformMode;
}>();
const emit = defineEmits<{
  select: [path: NodePath | null];
  transform: [path: NodePath, transform: Transform];
}>();

const container = useTemplateRef<HTMLElement>("container");
/** Why the scene can't be shown. */
const error = ref<string | null>(null);
let view: Viewport | undefined;
let unmounted = false;

/** Builds the scene, so one that doesn't fit its scripts shows the banner, not a crash. */
function rebuild() {
  const message = loadError(props.doc, props.scripts);
  if (message !== null) {
    error.value = message;
    return;
  }
  try {
    view?.show(props.doc, props.scripts, props.selected);
    error.value = null;
  } catch (error_) {
    // A script's build() threw.
    error.value = messageOf(error_);
  }
}

onMounted(async () => {
  // Colliders need Rapier's WebAssembly started before the first build.
  try {
    await initPhysics();
  } catch (error_) {
    error.value = messageOf(error_);
    return;
  }
  if (unmounted || container.value === null) {
    return;
  }
  view = new Viewport(container.value, {
    select: (path) => emit("select", path),
    transform: (path, t) => emit("transform", path, t),
  });
  view.setMode(props.mode);
  rebuild();
});
onUnmounted(() => {
  unmounted = true;
  view?.dispose();
});

watch(() => [props.doc, props.scripts], rebuild);
watch(
  () => props.selected,
  (path) => view?.select(path),
);
watch(
  () => props.mode,
  (mode) => view?.setMode(mode),
);
</script>

<template>
  <section class="relative h-full min-h-0 min-w-0 bg-black">
    <div v-show="!error" ref="container" class="absolute inset-0" />
    <div v-if="error" role="alert" class="alert alert-error m-4">
      <div>
        <p class="font-semibold">Can't show the scene.</p>
        <p class="text-sm">{{ error }}</p>
      </div>
    </div>
    <p class="pointer-events-none absolute bottom-2 left-3 text-xs text-white/50">
      W move · E rotate · R scale · drag to orbit · click to select
    </p>
  </section>
</template>
