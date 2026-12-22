<script setup lang="ts">
import { computed, onUnmounted, ref } from "vue";
import { sounds } from "@couch/games/sound";
import { player, stop } from "./player.ts";
import { screens } from "./screens.ts";

const hash = ref(location.hash.slice(1));
const read = () => (hash.value = location.hash.slice(1));
addEventListener("hashchange", read);
onUnmounted(() => removeEventListener("hashchange", read));

const screen = computed(() => screens.find((s) => s.id === hash.value) ?? screens[0]);
const song = computed(() => sounds.find((s) => s.id === player.playing)?.song);
</script>

<template>
  <header>
    <h1>Couch Games Dev</h1>
    <nav>
      <a
        v-for="s in screens"
        :key="s.id"
        :href="`#${s.id}`"
        :aria-current="s === screen ? 'page' : undefined"
        >{{ s.name }}</a
      >
    </nav>
    <button v-if="song" class="song" @click="stop">Stop {{ song.name }}</button>
  </header>
  <main><component :is="screen.component" /></main>
</template>

<style scoped>
header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 20px;
  padding: 10px 16px;
  background: var(--deep);
}
h1 {
  font-size: 20px;
}
nav {
  display: flex;
  gap: 6px;
}
a {
  display: grid;
  place-items: center;
  min-height: 44px;
  padding: 0 16px;
  border-radius: 12px;
  color: var(--ink);
  font-weight: 500;
  text-decoration: none;
}
a[aria-current="page"] {
  color: var(--dark);
}
.song {
  margin-left: auto;
  background: var(--hot);
  color: #2b0f08;
}
main {
  flex: 1;
  min-height: 0;
  overflow: auto;
}
</style>

<style>
#app {
  display: flex;
  flex-direction: column;
}
</style>
