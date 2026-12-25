<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { games } from "@couch/games";
import GameBox from "../components/GameBox.vue";
import JoinInfo from "../components/JoinInfo.vue";
import SoundButton from "../components/SoundButton.vue";
import Leaflet from "../components/Leaflet.vue";
import type { Session } from "../session.ts";

const props = defineProps<{ session: Session; code: string }>();

const focused = computed(() => games[props.session.state.focus]);

const row = ref<HTMLElement>();
/** Brings the picked box to the middle of the shelf, as far as the shelf scrolls. */
function showPicked(behavior: ScrollBehavior) {
  const box = row.value?.children[props.session.state.focus];
  box?.scrollIntoView({ behavior, inline: "center", block: "nearest" });
}
onMounted(() => showPicked("instant"));
watch(
  () => props.session.state.focus,
  () => showPicked("auto"), // smooth or not is up to the style
);
</script>

<template>
  <div class="flex h-screen gap-[calc(3*var(--u))] p-[calc(3.6*var(--u))]">
    <section class="flex min-h-0 min-w-0 flex-1 flex-col justify-center">
      <h1 class="toy-title text-[calc(6.6*var(--u))] leading-none">Couch Games</h1>
      <div class="shelf">
        <div ref="row" class="row">
          <GameBox
            v-for="(game, index) in games"
            :key="game.id"
            :game="game"
            :picked="session.state.focus === index"
            @click="session.state.focus = index"
          />
        </div>
      </div>
      <div class="plank" />
      <Leaflet
        v-if="focused"
        :key="focused.id"
        :game="focused"
        :ready="session.canStart(focused.id)"
        @start="session.start(focused.id)"
      />
    </section>
    <aside class="toy-block flex min-h-0 w-80 flex-col p-6 2xl:w-96">
      <JoinInfo
        :code="code"
        :players="session.room.players"
        :leader="session.room.leader"
        :seats="focused?.maxPlayers"
      />
      <SoundButton class="mt-auto self-center" />
    </aside>
  </div>
</template>

<style scoped>
.shelf {
  position: relative;
  z-index: 1;
  flex: none;
  /* Scrolling cuts off what sticks out, so the picked box gets room above and over the plank. */
  margin-bottom: calc(-5 * var(--u));
  overflow-x: auto;
  scroll-behavior: smooth;
  scrollbar-width: none;
}
/* Boxes all as wide as the widest, wider when there is room. */
.row {
  display: grid;
  width: max-content;
  min-width: 100%;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  gap: calc(2.4 * var(--u));
  padding: calc(3.4 * var(--u)) calc(3 * var(--u)) calc(5 * var(--u));
}
.plank {
  height: calc(2.4 * var(--u));
  margin-bottom: calc(3.8 * var(--u));
  flex: none;
  border-radius: calc(0.8 * var(--u));
  background: var(--timber);
  box-shadow:
    inset 0 calc(-0.8 * var(--u)) 0 var(--bark),
    0 calc(1 * var(--u)) 0 rgb(0 0 0 / 0.25);
}
@media (prefers-reduced-motion: reduce) {
  .shelf {
    scroll-behavior: auto;
  }
}
</style>
