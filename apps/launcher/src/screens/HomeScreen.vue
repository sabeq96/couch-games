<script setup lang="ts">
import { games } from "@couch/games";
import JoinInfo from "../components/JoinInfo.vue";
import type { Session } from "../session.ts";

defineProps<{ session: Session; code: string }>();
</script>

<template>
  <div class="flex min-h-screen gap-8 p-10">
    <section class="flex flex-1 flex-col gap-6">
      <h1 class="text-7xl font-bold">Couch Games</h1>
      <div class="grid grid-cols-2 gap-6">
        <button
          v-for="(game, index) in games"
          :key="game.id"
          class="card bg-base-100 text-left shadow-xl"
          :class="{ 'ring-4 ring-primary': session.state.focus === index }"
          @click="session.selectGame(game.id)"
        >
          <div class="card-body">
            <h2 class="card-title text-4xl">{{ game.name }}</h2>
            <p class="text-xl opacity-70">{{ game.minPlayers }}–{{ game.maxPlayers }} players</p>
          </div>
        </button>
      </div>
      <p class="mt-auto text-2xl opacity-70">Leader: ↑↓ choose · A select</p>
    </section>
    <aside class="w-96 rounded-box bg-base-100 p-6">
      <JoinInfo :code="code" :players="session.room.players" :leader="session.room.leader" />
    </aside>
  </div>
</template>
