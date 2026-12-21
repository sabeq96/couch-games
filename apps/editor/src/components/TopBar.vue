<script setup lang="ts">
import type { SceneGame } from "@couch/engine";

defineProps<{
  games: Array<SceneGame>;
  gameId: string;
  canUndo: boolean;
  canRedo: boolean;
  dirty: boolean;
  playing: boolean;
  /** How many keyboard players the game's layout has keys for. */
  maxPlayers: number;
}>();
const emit = defineEmits<{
  pickGame: [id: string];
  undo: [];
  redo: [];
  save: [];
  play: [];
  stop: [];
}>();
const players = defineModel<number>("players", { required: true });

function pick(e: Event) {
  if (e.target !== null && "value" in e.target) {
    emit("pickGame", String(e.target.value));
  }
}
function pickPlayers(e: Event) {
  if (e.target !== null && "value" in e.target) {
    players.value = Number(e.target.value);
  }
}
</script>

<template>
  <header class="flex items-center gap-2 border-b border-base-300 bg-base-200 px-3 py-2">
    <select
      class="select select-sm w-36"
      :disabled="playing"
      :value="gameId"
      aria-label="Game"
      @change="pick"
    >
      <option v-for="g in games" :key="g.id" :value="g.id">{{ g.name }}</option>
    </select>
    <div class="join">
      <button
        class="btn btn-sm join-item"
        :disabled="!canUndo || playing"
        title="Undo (Ctrl+Z)"
        @click="emit('undo')"
      >
        ↶
      </button>
      <button
        class="btn btn-sm join-item"
        :disabled="!canRedo || playing"
        title="Redo (Ctrl+Shift+Z)"
        @click="emit('redo')"
      >
        ↷
      </button>
    </div>
    <button
      class="btn btn-sm btn-primary"
      :disabled="playing"
      title="Save (Ctrl+S)"
      @click="emit('save')"
    >
      Save
    </button>
    <div class="join">
      <button v-if="playing" class="btn btn-sm btn-error join-item" @click="emit('stop')">
        ■ Stop
      </button>
      <button
        v-else
        class="btn btn-sm join-item"
        :disabled="maxPlayers === 0"
        :title="maxPlayers === 0 ? 'No keyboard controls for this layout yet' : 'Play'"
        @click="emit('play')"
      >
        ▶ Play
      </button>
      <select
        class="select select-sm join-item w-32"
        :value="players"
        :disabled="playing"
        aria-label="Players"
        @change="pickPlayers"
      >
        <option v-for="n in Math.max(1, maxPlayers)" :key="n" :value="n">
          {{ n }} {{ n === 1 ? "player" : "players" }}
        </option>
      </select>
    </div>
    <span v-if="dirty" class="badge badge-warning ml-auto">● unsaved</span>
  </header>
</template>
