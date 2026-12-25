<script setup lang="ts">
import { computed, ref } from "vue";
import type { Component } from "vue";
import type { ControllerLayout } from "@couch/games";
import GamepadFrame from "./GamepadFrame.vue";
import DpadLayout from "./layouts/DpadLayout.vue";
import StickAbxLayout from "./layouts/StickAbxLayout.vue";
import StickAimBxLayout from "./layouts/StickAimBxLayout.vue";
import StickAimLayout from "./layouts/StickAimLayout.vue";
import StickLayout from "./layouts/StickLayout.vue";
import InfoButton from "./install/InfoButton.vue";
import InstallDialog from "./install/InstallDialog.vue";
import VersionTag from "./VersionTag.vue";
import TurnSideways from "./rotate/TurnSideways.vue";
import { useUpright } from "./rotate/useUpright.ts";
import { isLeader, join, state } from "./session.ts";

const layouts: Record<ControllerLayout, Component> = {
  dpad: DpadLayout,
  stick: StickLayout,
  "stick-abx": StickAbxLayout,
  "stick-aim": StickAimLayout,
  "stick-aim-bx": StickAimBxLayout,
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

// Games are played sideways, so the phone is turned from the start. Taking a layout away also lets go
// of whatever was held.
const upright = useUpright();

function submit() {
  const trimmed = name.value.trim();
  if (trimmed) {
    void join(code.value, trimmed);
  }
}
</script>

<template>
  <main class="min-h-dvh bg-base-200 text-base-content">
    <TurnSideways v-if="upright" />
    <form
      v-else-if="state.status !== 'joined'"
      class="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-5 p-6"
      @submit.prevent="submit"
    >
      <h1 class="text-center text-5xl font-black text-primary">Couch Games</h1>
      <!-- In one row, so that all of it fits above a phone's keyboard. -->
      <div class="flex gap-3">
        <input
          v-model="code"
          class="input input-xl w-36 rounded-full bg-base-300 text-center font-black tracking-widest uppercase"
          placeholder="CODE"
          maxlength="4"
          required
          autocapitalize="characters"
          autocomplete="off"
          @input="code = code.toUpperCase()"
        />
        <input
          v-model="name"
          class="input input-xl min-w-0 flex-1 rounded-full bg-base-300 text-center font-extrabold"
          placeholder="Your name"
          maxlength="12"
          required
          autocomplete="off"
        />
        <button
          class="btn btn-primary btn-xl rounded-full font-black shadow-(--toy-shadow) active:translate-y-1 active:shadow-none"
          :disabled="state.status === 'connecting'"
        >
          {{ state.status === "connecting" ? "Joining…" : "Join" }}
        </button>
      </div>
    </form>
    <component
      :is="showQuit ? GamepadFrame : 'div'"
      v-else-if="layout === null"
      class="flex min-h-screen flex-col items-center gap-6 p-6 text-center"
    >
      <h1 v-if="!showQuit" class="text-3xl font-black">{{ state.name }}</h1>
      <ul class="flex w-full max-w-sm flex-col gap-3 text-2xl font-extrabold">
        <li
          v-for="p in state.room?.players ?? []"
          :key="p.id"
          class="rounded-full bg-base-300 px-4 py-2 shadow-(--toy-shadow)"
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
    <!-- The leader's menu has the i button in its frame: a corner would cover a key. -->
    <InfoButton
      v-if="state.status !== 'joined' || (layout === null && !showQuit)"
      class="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-[max(0.75rem,env(safe-area-inset-left))]"
    />
    <!-- Never over a game's controls. -->
    <InstallDialog
      v-if="state.status !== 'joined' || layout === null || !state.room?.inGame"
      :code="code"
    />
    <div v-if="state.toast" class="toast toast-top toast-center">
      <div class="alert alert-error rounded-full text-xl font-extrabold shadow-(--toy-shadow)">
        {{ state.toast }}
      </div>
    </div>
    <VersionTag />
  </main>
</template>
