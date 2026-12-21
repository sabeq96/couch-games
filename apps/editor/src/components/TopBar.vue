<script setup lang="ts">
import type { SceneGame } from "@couch/engine";

defineProps<{
  games: Array<SceneGame>;
  gameId: string;
  canUndo: boolean;
  canRedo: boolean;
  dirty: boolean;
}>();
const emit = defineEmits<{
  pickGame: [id: string];
  undo: [];
  redo: [];
  save: [];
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
    <select class="select select-sm w-36" :value="gameId" aria-label="Game" @change="pick">
      <option v-for="g in games" :key="g.id" :value="g.id">{{ g.name }}</option>
    </select>
    <div class="join">
      <button
        class="btn btn-sm join-item"
        :disabled="!canUndo"
        title="Undo (Ctrl+Z)"
        @click="emit('undo')"
      >
        ↶
      </button>
      <button
        class="btn btn-sm join-item"
        :disabled="!canRedo"
        title="Redo (Ctrl+Shift+Z)"
        @click="emit('redo')"
      >
        ↷
      </button>
    </div>
    <button class="btn btn-sm btn-primary" title="Save (Ctrl+S)" @click="emit('save')">Save</button>
    <div class="join">
      <button class="btn btn-sm join-item" disabled title="Play mode is not built yet">
        ▶ Play
      </button>
      <select
        class="select select-sm join-item w-32"
        :value="players"
        aria-label="Players"
        @change="pickPlayers"
      >
        <option v-for="n in 4" :key="n" :value="n">
          {{ n }} {{ n === 1 ? "player" : "players" }}
        </option>
      </select>
    </div>
    <span v-if="dirty" class="badge badge-warning ml-auto">● unsaved</span>
  </header>
</template>
