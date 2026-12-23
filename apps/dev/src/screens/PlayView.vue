<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, useTemplateRef } from "vue";
import { PLAYER_COLORS } from "@couch/games";
import type { Game, GameInstance, GameResult } from "@couch/games";
import { createKeys } from "../keys.ts";
import APad from "./APad.vue";

/** The game itself, as on the TV, with you as the only player. */

const props = defineProps<{ game: Game }>();
const YOU = { id: "you", name: "You", index: 0, color: PLAYER_COLORS[0] };

const container = useTemplateRef<HTMLElement>("container");
const scores = shallowRef<GameResult["scores"] | null>(null);
const showKeys = ref(false);
/** The manual of the game library, a panel per block of its text. */
const panels = computed(() =>
  props.game.manual.split("\n\n").map((panel) => {
    const [heading, ...lines] = panel.split("\n");
    return { heading, text: lines.join("\n") };
  }),
);
/** A new one for every match, so that nothing of the pad is left over. */
const round = ref(0);

let instance: GameInstance | null = null;
const send = (data: unknown) => instance?.input(YOU.id, data);
const keys = createKeys(send);

function start() {
  instance?.stop();
  keys.releaseAll();
  scores.value = null;
  round.value++;
  instance = props.game.create({
    container: container.value!,
    players: [YOU],
    end: (result) => (scores.value = result.scores),
  });
}

function keydown(event: KeyboardEvent) {
  if (!event.repeat && !event.metaKey && !event.ctrlKey && keys.down(event.code)) {
    event.preventDefault(); // space would press a focused button
  }
}

function keyup(event: KeyboardEvent) {
  if (keys.up(event.code)) {
    event.preventDefault();
  }
}

onMounted(() => {
  start();
  addEventListener("keydown", keydown);
  addEventListener("keyup", keyup);
  addEventListener("blur", keys.releaseAll);
});
onUnmounted(() => {
  removeEventListener("keydown", keydown);
  removeEventListener("keyup", keyup);
  removeEventListener("blur", keys.releaseAll);
  instance?.stop();
});
</script>

<template>
  <div class="play">
    <div ref="container" class="stage"></div>

    <div v-if="scores" class="scores">
      <h2>Match over</h2>
      <ol>
        <li v-for="s in scores" :key="s.playerId">
          <span>{{ s.name ?? YOU.name }}</span>
          <span>{{ s.score }}</span>
        </li>
      </ol>
      <button @click="start">Again</button>
    </div>

    <APad :key="round" class="a" @input="send" />

    <div class="help">
      <div v-if="showKeys" class="keys">
        <p><b>WASD</b> stick · <b>A</b> the pad · <b>Space</b> B · <b>X</b> X</p>
        <div class="panels">
          <section v-for="panel in panels" :key="panel.heading">
            <h3>{{ panel.heading }}</h3>
            <p class="manual">{{ panel.text }}</p>
          </section>
        </div>
      </div>
      <button aria-label="Show the keys" :aria-pressed="showKeys" @click="showKeys = !showKeys">
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <path
            d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          />
          <circle cx="12" cy="12" r="3" fill="currentColor" />
        </svg>
      </button>
    </div>
  </div>
</template>

<style scoped>
.play {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}
.stage {
  position: absolute;
  inset: 0;
}
.a {
  position: absolute;
  right: 24px;
  bottom: 96px; /* clear of the clock most games put in the corner */
  z-index: 11; /* stays usable under the open manual */
}
.help {
  position: absolute;
  left: 50%;
  bottom: 12px;
  translate: -50% 0;
  z-index: 10;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}
.keys,
.scores {
  background: var(--wood);
  border-radius: 16px;
  box-shadow: var(--toy-shadow);
  padding: 12px 20px;
}
.keys {
  width: min(860px, 92vw);
  max-height: 60vh;
  overflow-y: auto;
}
.panels {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 4px 24px;
  margin-top: 8px;
}
h3 {
  margin: 0;
  color: var(--gold);
}
.manual {
  white-space: pre-line;
}
.scores {
  position: absolute;
  left: 50%;
  top: 50%;
  translate: -50% -50%;
  z-index: 11;
  min-width: 240px;
  display: grid;
  gap: 12px;
}
.scores button {
  background: var(--gold);
  color: var(--wood);
}
ol {
  margin: 0;
  padding: 0;
  list-style: none;
}
li {
  display: flex;
  justify-content: space-between;
  gap: 24px;
}
</style>
