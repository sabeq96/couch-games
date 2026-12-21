<script setup lang="ts">
import { onMounted, onUnmounted, ref, useTemplateRef, watch } from "vue";
import { parseScene } from "@couch/engine";
import type { SceneFile, ScriptRegistry } from "@couch/engine";
import type { NodePath } from "../doc.ts";
import { Viewport } from "../viewport.ts";
import type { Transform, TransformMode } from "../viewport.ts";

const props = defineProps<{
  scene: SceneFile;
  scripts: ScriptRegistry;
  selected: NodePath | null;
  mode: TransformMode;
}>();
const emit = defineEmits<{
  select: [path: NodePath | null];
  transform: [path: NodePath, transform: Transform];
}>();

const container = useTemplateRef<HTMLElement>("container");
/** Why the scene can't be shown: the bad node's path and the reason. */
const error = ref<{ path: string; message: string } | null>(null);
let view: Viewport | undefined;

/** Parses then builds, so a scene that doesn't fit its scripts shows the banner, not a crash. */
function rebuild() {
  try {
    view?.show(parseScene(props.scene, props.scripts), props.scripts, props.selected);
    error.value = null;
  } catch (e) {
    const path = typeof e === "object" && e !== null && "path" in e ? String(e.path) : "";
    error.value = { path, message: String(e) };
  }
}

onMounted(() => {
  view = new Viewport(container.value!, {
    select: (path) => emit("select", path),
    transform: (path, t) => emit("transform", path, t),
  });
  view.setMode(props.mode);
  rebuild();
});
onUnmounted(() => view?.dispose());

watch(() => [props.scene, props.scripts], rebuild);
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
  <section class="relative min-h-0 min-w-0 bg-black">
    <div v-show="!error" ref="container" class="absolute inset-0" />
    <div v-if="error" role="alert" class="alert alert-error m-4">
      <div>
        <p class="font-semibold">Can't show the scene: node “{{ error.path || "(scene)" }}” doesn't fit its scripts.</p>
        <p class="text-sm">{{ error.message }}</p>
      </div>
    </div>
    <p class="pointer-events-none absolute bottom-2 left-3 text-xs text-white/50">
      W move · E rotate · R scale · drag to orbit · click to select
    </p>
  </section>
</template>
