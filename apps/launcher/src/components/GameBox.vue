<script setup lang="ts">
import type { GameDefinition } from "@couch/games";

// A game's box standing on the shelf; the picked one is pulled out of the row.
defineProps<{ game: GameDefinition; picked: boolean }>();
</script>

<template>
  <button
    type="button"
    class="game-box"
    :class="{ picked }"
    :style="{ '--box': game.box.color }"
    :aria-pressed="picked"
  >
    <span class="art" :style="{ backgroundImage: game.box.art }" />
    <span class="label">
      <span class="name">{{ game.name }}</span>
      <span class="players">{{ game.minPlayers }}–{{ game.maxPlayers }} players</span>
    </span>
  </button>
</template>

<style scoped>
.game-box {
  display: flex;
  flex: 1;
  min-width: 0;
  height: calc(24 * var(--u));
  flex-direction: column;
  gap: calc(1.1 * var(--u));
  padding: calc(1.2 * var(--u));
  background: var(--box);
  color: var(--cream);
  cursor: pointer;
  border-radius: calc(1.4 * var(--u)) calc(1.4 * var(--u)) calc(0.6 * var(--u)) calc(0.6 * var(--u));
  /* The darker edges of a cardboard lid and floor. */
  box-shadow:
    inset 0 calc(0.6 * var(--u)) 0 rgb(255 255 255 / 0.25),
    inset 0 calc(-1 * var(--u)) 0 rgb(0 0 0 / 0.25);
  transform-origin: bottom;
  transition:
    translate 0.25s cubic-bezier(0.3, 1.6, 0.5, 1),
    scale 0.25s cubic-bezier(0.3, 1.6, 0.5, 1);
}
.picked {
  position: relative;
  z-index: 1;
  translate: 0 calc(2 * var(--u));
  scale: 1.1;
  box-shadow:
    0 0 0 calc(0.6 * var(--u)) var(--gold),
    0 calc(1.6 * var(--u)) 0 calc(0.6 * var(--u)) rgb(0 0 0 / 0.3),
    inset 0 calc(-1 * var(--u)) 0 rgb(0 0 0 / 0.25);
}
.art {
  flex: 1;
  border-radius: calc(0.8 * var(--u));
  background-size: calc(7 * var(--u)) calc(7 * var(--u));
}
.label {
  display: flex;
  flex-direction: column;
  padding: calc(0.6 * var(--u));
  border-radius: calc(0.8 * var(--u));
  background: var(--cream);
  color: var(--wood);
}
.name {
  overflow: hidden;
  font-size: calc(3.2 * var(--u));
  font-weight: 900;
  line-height: 1.1;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.players {
  font-size: calc(1.8 * var(--u));
  font-weight: 800;
}
@media (prefers-reduced-motion: reduce) {
  .game-box {
    transition: none;
  }
}
</style>
