<script setup lang="ts">
import { computed } from "vue";
import { games } from "@couch/games";
import JoinInfo from "../components/JoinInfo.vue";
import PadButton from "../components/PadButton.vue";
import type { Session } from "../session.ts";

const props = defineProps<{ session: Session; code: string }>();

const dev = import.meta.env.DEV;
const focused = computed(() => games[props.session.state.focus]);
</script>

<template>
  <div class="flex h-screen gap-8 p-10">
    <section class="flex flex-1 flex-col gap-6">
      <h1 class="text-7xl font-bold">Couch Games</h1>
      <div class="grid grid-cols-2 gap-6">
        <button
          v-for="(game, index) in games"
          :key="game.id"
          class="card bg-base-100 text-left shadow-xl"
          :class="{
            'ring-4 ring-primary': session.state.focus === index,
            'opacity-50': !session.canStart(game.id),
          }"
          @click="session.start(game.id)"
        >
          <div class="card-body">
            <h2 class="card-title text-4xl">
              {{ game.name }}
              <PadButton
                v-if="session.state.focus === index && session.canStart(game.id)"
                button="a"
                class="ml-auto"
              />
            </h2>
            <p class="text-xl opacity-70">{{ game.minPlayers }}–{{ game.maxPlayers }} players</p>
          </div>
        </button>
      </div>
      <a v-if="dev" href="?kart-preview" class="link text-xl opacity-70">Kart free view (dev)</a>
    </section>
    <aside class="flex min-h-0 w-96 flex-col rounded-box bg-base-100 p-6">
      <JoinInfo
        :code="code"
        :players="session.room.players"
        :leader="session.room.leader"
        :seats="focused?.maxPlayers"
      />
    </aside>
  </div>
</template>
