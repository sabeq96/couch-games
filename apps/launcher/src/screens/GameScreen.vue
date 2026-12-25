<script setup lang="ts">
import { onMounted, useTemplateRef } from "vue";
import { games } from "@couch/games";
import type { Session } from "../session.ts";
import { playEffect } from "../sound.ts";

const props = defineProps<{ session: Session }>();
const container = useTemplateRef<HTMLElement>("container");

onMounted(() => {
  const def = games.find((g) => g.id === props.session.state.gameId);
  if (!def || !container.value) {
    return;
  }
  props.session.attachGame(
    def.create({
      container: container.value,
      players: props.session.playing,
      end: props.session.finish,
      play: (effect) => playEffect(def.id, effect),
    }),
  );
});

function quit() {
  if (confirm("Quit the game?")) {
    props.session.quit();
  }
}
</script>

<template>
  <div ref="container" class="fixed inset-0 bg-base-200">
    <button
      class="btn btn-sm btn-neutral absolute top-3 right-3 z-10 rounded-full font-extrabold"
      @click="quit"
    >
      Quit
    </button>
  </div>
</template>
