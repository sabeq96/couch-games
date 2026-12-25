<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from "vue";
import { games } from "@couch/games";
import { createHost } from "@couch/net";
import type { Host } from "@couch/net";
import { keyboardToDpad } from "./keyboard.ts";
import { createSession } from "./session.ts";
import { playEffect, playSong, startSound, unlockSound } from "./sound.ts";
import GameScreen from "./screens/GameScreen.vue";
import HomeScreen from "./screens/HomeScreen.vue";
import SummaryScreen from "./screens/SummaryScreen.vue";
import VersionTag from "./VersionTag.vue";

const code = ref("");
const toast = ref<string | null>(null);
let host: Host | undefined;
let unmounted = false;
let toastTimer: ReturnType<typeof setTimeout> | undefined;

// The session exists before the host connects so the UI is usable (and testable) without a code.
const session = createSession({ send: (connId, msg) => host?.send(connId, msg) }, games);

function showToast(message: string) {
  toast.value = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.value = null), 4000);
}

function onKeydown(event: KeyboardEvent) {
  const input = keyboardToDpad(event.key);
  if (input) {
    event.preventDefault(); // keeps Enter from also clicking a focused button
    session.menu(input);
  }
}

watch(
  () => (session.state.screen === "game" ? session.state.gameId : "menu"),
  (id) => playSong(id ?? "menu"),
  { immediate: true },
);
watch(
  () => session.state.screen,
  (screen) => playEffect("menu", { home: "back", game: "select", summary: "win" }[screen]),
);
watch(
  () => session.state.focus,
  () => playEffect("menu", "move"),
);
watch(
  () => session.room.players.length,
  (now, before) => now > before && playEffect("menu", "join"),
);

onMounted(async () => {
  window.addEventListener("keydown", onKeydown);
  window.addEventListener("pointerdown", unlockSound);
  window.addEventListener("keydown", unlockSound);
  startSound();
  try {
    const created = await createHost();
    if (unmounted) {
      created.close();
      return;
    }
    created.onMessage(session.handleMessage);
    created.onDisconnect(session.handleDisconnect);
    host = created;
    code.value = created.code;
  } catch {
    showToast("Can't reach the connection server");
  }
});

onUnmounted(() => {
  unmounted = true;
  window.removeEventListener("keydown", onKeydown);
  window.removeEventListener("pointerdown", unlockSound);
  window.removeEventListener("keydown", unlockSound);
  clearTimeout(toastTimer);
  host?.close();
});
</script>

<template>
  <main class="min-h-screen bg-base-200 text-base-content">
    <HomeScreen v-if="session.state.screen === 'home'" :session="session" :code="code" />
    <GameScreen v-else-if="session.state.screen === 'game'" :session="session" />
    <SummaryScreen v-else :session="session" />
    <div v-if="toast" class="toast toast-top toast-center">
      <div class="alert alert-error rounded-full text-xl font-extrabold shadow-(--toy-shadow)">
        {{ toast }}
      </div>
    </div>
    <VersionTag />
  </main>
</template>
