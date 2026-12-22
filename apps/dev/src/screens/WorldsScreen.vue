<script setup lang="ts">
import {
  computed,
  onMounted,
  onUnmounted,
  reactive,
  ref,
  shallowRef,
  useTemplateRef,
  watch,
} from "vue";
import { previews } from "@couch/games/previews";
import type { Picked, PreviewScene } from "@couch/games/previews";
import { play, player } from "../player.ts";

const MAX_DT = 1 / 30; // s; a stalled tab resumes without a huge step
const SPEEDS = [
  { value: 0, name: "Paused" },
  { value: 0.25, name: "Slow" },
  { value: 1, name: "Normal" },
];

const container = useTemplateRef<HTMLElement>("container");
const game = shallowRef(previews[0]);
const speed = ref(1);
/** What was picked per game, kept while switching between them. */
const picked = reactive<Record<string, Picked>>(
  Object.fromEntries(previews.map((p): [string, Picked] => [p.id, {}])),
);

/** The current choices, each with the option in force. */
const choices = computed(() => {
  const chosen = picked[game.value.id];
  return game.value.choices(chosen).map((c) => ({
    ...c,
    value: (c.options.find((o) => o.value === chosen[c.id]) ?? c.options[0]).value,
  }));
});
const values = computed<Picked>(() =>
  Object.fromEntries(choices.value.map((c) => [c.id, c.value])),
);

let scene: PreviewScene | null = null;
let frame = 0;
let last: number | null = null;

function build() {
  scene?.dispose();
  scene = container.value && game.value.create(container.value, values.value);
  last = null;
}

function loop(now: number) {
  frame = requestAnimationFrame(loop);
  const dt = last === null ? 0 : Math.min((now - last) / 1000, MAX_DT);
  last = now;
  if (scene && !scene.update(dt * speed.value)) {
    build(); // the bots are done: start over
  }
}

onMounted(() => {
  build();
  frame = requestAnimationFrame(loop);
});
watch(() => [game.value.id, JSON.stringify(values.value)].join(), build);
onUnmounted(() => {
  cancelAnimationFrame(frame);
  scene?.dispose();
});
</script>

<template>
  <div class="screen">
    <div class="bar">
      <div class="group" role="group" aria-label="Game">
        <button v-for="p in previews" :key="p.id" :aria-pressed="p === game" @click="game = p">
          {{ p.name }}
        </button>
      </div>
      <label v-for="c in choices" :key="c.id">
        {{ c.name }}
        <select
          :value="c.value"
          @change="picked[game.id][c.id] = ($event.target as HTMLSelectElement).value"
        >
          <option v-for="o in c.options" :key="o.value" :value="o.value">{{ o.name }}</option>
        </select>
      </label>
      <label>
        Speed
        <select v-model="speed">
          <option v-for="s in SPEEDS" :key="s.value" :value="s.value">{{ s.name }}</option>
        </select>
      </label>
      <button v-if="player.playing !== game.id" @click="play(game.id)">Play its music</button>
    </div>
    <div ref="container" class="world"></div>
  </div>
</template>

<style scoped>
.screen {
  display: flex;
  flex-direction: column;
  height: 100%;
}
.bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
  padding: 10px 16px;
}
.group {
  display: flex;
  gap: 6px;
}
label {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
}
select {
  font: inherit;
  font-size: 16px;
  min-height: 44px;
  padding: 0 10px;
  color: var(--cream);
  background: var(--wood);
  border: 0;
  border-radius: 999px;
}
.world {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  background: var(--page);
  cursor: grab;
}
.world:active {
  cursor: grabbing;
}
@media (max-width: 680px) {
  label {
    flex: 1 1 40%;
    display: grid;
    gap: 0;
    font-size: 13px;
  }
}
</style>
