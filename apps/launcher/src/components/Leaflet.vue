<script setup lang="ts">
import { computed } from "vue";
import type { GameDefinition } from "@couch/games";
import PadAction from "./PadAction.vue";

// The folded paper from the picked box: the game's manual, a panel per block of its text.
const props = defineProps<{ game: GameDefinition; ready: boolean }>();
defineEmits<{ start: [] }>();

const panels = computed(() =>
  props.game.manual.split("\n\n").map((panel) => {
    const [heading, ...lines] = panel.split("\n");
    return { heading, text: lines.join("\n") };
  }),
);
</script>

<template>
  <article class="leaflet">
    <header>
      <h2>How to play {{ game.name }}</h2>
      <PadAction button="a" :disabled="!ready" @click="$emit('start')">
        {{ ready ? "Start" : "Waiting for players" }}
      </PadAction>
    </header>
    <div class="panels">
      <section v-for="panel in panels" :key="panel.heading">
        <h3>{{ panel.heading }}</h3>
        <p>{{ panel.text }}</p>
      </section>
    </div>
  </article>
</template>

<style scoped>
.leaflet {
  display: flex;
  min-height: 0;
  flex-direction: column;
  border-radius: calc(1.4 * var(--u));
  background: var(--linen);
  color: var(--wood);
  box-shadow: 0 calc(0.8 * var(--u)) 0 rgb(0 0 0 / 0.28);
  transform-origin: top;
  animation: unfold 0.3s cubic-bezier(0.3, 1.4, 0.5, 1);
}
@keyframes unfold {
  from {
    scale: 1 0.6;
  }
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: calc(2 * var(--u));
  padding: calc(1 * var(--u)) calc(2.2 * var(--u));
  border-bottom: calc(0.4 * var(--u)) dashed var(--timber);
}
h2 {
  font-size: calc(3.6 * var(--u));
  font-weight: 900;
  line-height: 1.1;
}
.panels {
  display: grid;
  min-height: 0;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  overflow-y: auto;
}
section {
  padding: calc(1.4 * var(--u)) calc(1.8 * var(--u)) calc(1.8 * var(--u));
}
/* The creases of the fold. */
section + section {
  background: linear-gradient(90deg, rgb(122 74 40 / 0.2), transparent calc(2 * var(--u)));
  border-left: 2px solid rgb(122 74 40 / 0.25);
}
h3 {
  margin-bottom: calc(0.8 * var(--u));
  color: var(--brick);
  font-size: calc(2.6 * var(--u));
  font-weight: 900;
}
p {
  font-size: calc(2.3 * var(--u));
  font-weight: 800;
  line-height: 1.45;
  white-space: pre-line;
}
@media (prefers-reduced-motion: reduce) {
  .leaflet {
    animation: none;
  }
}
</style>
