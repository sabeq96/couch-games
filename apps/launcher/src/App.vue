<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import { games } from "@couch/games";
import { createHost } from "@couch/net";
import type { Host } from "@couch/net";
import { keyboardToDpad } from "./keyboard.ts";
import { createSession } from "./session.ts";
import GameScreen from "./screens/GameScreen.vue";
import HomeScreen from "./screens/HomeScreen.vue";
import LobbyScreen from "./screens/LobbyScreen.vue";
import SummaryScreen from "./screens/SummaryScreen.vue";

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

onMounted(async () => {
  window.addEventListener("keydown", onKeydown);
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
  clearTimeout(toastTimer);
  host?.close();
});
</script>

<template>
  <main class="min-h-screen bg-base-200 text-base-content">
    <HomeScreen v-if="session.state.screen === 'home'" :session="session" :code="code" />
    <LobbyScreen v-else-if="session.state.screen === 'lobby'" :session="session" :code="code" />
    <GameScreen v-else-if="session.state.screen === 'game'" :session="session" />
    <SummaryScreen v-else :session="session" />
    <div v-if="toast" class="toast toast-top toast-center">
      <div class="alert alert-error text-xl">{{ toast }}</div>
    </div>
  </main>
</template>
