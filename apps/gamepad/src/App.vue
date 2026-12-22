<script setup lang="ts">
import { computed, ref } from "vue";
import type { Component } from "vue";
import type { ControllerLayout } from "@couch/games";
import GamepadFrame from "./GamepadFrame.vue";
import DpadLayout from "./layouts/DpadLayout.vue";
import StickAimLayout from "./layouts/StickAimLayout.vue";
import StickLayout from "./layouts/StickLayout.vue";
import TiltAbxLayout from "./layouts/TiltAbxLayout.vue";
import TiltLayout from "./layouts/TiltLayout.vue";
import VersionTag from "./VersionTag.vue";
import { isLeader, join, state } from "./session.ts";

const layouts: Record<ControllerLayout, Component> = {
  tilt: TiltLayout,
  "tilt-abx": TiltAbxLayout,
  dpad: DpadLayout,
  stick: StickLayout,
  "stick-aim": StickAimLayout,
};
/** The host's layout, or null (waiting screen) for none or one this gamepad doesn't know. */
const layout = computed(() =>
  state.layout !== null && Object.hasOwn(layouts, state.layout)
    ? layouts[state.layout as ControllerLayout]
    : null,
);

const code = ref(
  (new URLSearchParams(location.search).get("code") ?? "").toUpperCase().slice(0, 4),
);
const name = ref(state.name);
// A leader who is not playing still needs the frame for Quit.
const showQuit = computed(() => isLeader.value && state.room?.inGame === true);

function submit() {
  const trimmed = name.value.trim();
  if (trimmed) {
    void join(code.value, trimmed);
  }
}
</script>

<template>
  <main class="min-h-screen bg-base-200 text-base-content" data-theme="dark">
    <form
      v-if="state.status !== 'joined'"
      class="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-5 p-6"
      @submit.prevent="submit"
    >
      <h1 class="text-center text-5xl font-bold">Couch Games</h1>
      <input
        v-model="code"
        class="input input-xl w-full text-center tracking-widest uppercase"
        placeholder="CODE"
        maxlength="4"
        required
        autocapitalize="characters"
        autocomplete="off"
        @input="code = code.toUpperCase()"
      />
      <input
        v-model="name"
        class="input input-xl w-full text-center"
        placeholder="Your name"
        maxlength="12"
        required
        autocomplete="off"
      />
      <button class="btn btn-primary btn-xl" :disabled="state.status === 'connecting'">
        {{ state.status === "connecting" ? "Joining…" : "Join" }}
      </button>
    </form>
    <component
      :is="showQuit ? GamepadFrame : 'div'"
      v-else-if="layout === null"
      class="flex min-h-screen flex-col items-center gap-6 p-6 text-center"
    >
      <h1 v-if="!showQuit" class="text-3xl font-bold">{{ state.name }}</h1>
      <ul class="text-2xl">
        <li
          v-for="p in state.room?.players ?? []"
          :key="p.id"
          :class="{ 'opacity-40': !p.connected }"
        >
          {{ p.name }}
        </li>
      </ul>
      <p class="mt-auto mb-auto text-3xl">
        {{ state.room?.inGame ? "Waiting for the next game" : "Waiting for the leader…" }}
      </p>
    </component>
    <GamepadFrame v-else>
      <component :is="layout" />
    </GamepadFrame>
    <div v-if="state.toast" class="toast toast-top toast-center">
      <div class="alert alert-error text-xl">{{ state.toast }}</div>
    </div>
    <VersionTag />
  </main>
</template>
