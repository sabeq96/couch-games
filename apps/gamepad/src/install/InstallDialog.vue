<script setup lang="ts">
import { closeInstall, install, promptInstall } from "./install.ts";
import iosMenu from "./ios-menu.png";
import iosShare from "./ios-share.png";
import iosMore from "./ios-more.png";
import iosAdd from "./ios-add.png";

/** The host code, which the installed app does not get by itself. */
defineProps<{ code: string }>();

const iosSteps = [
  { text: "Tap the menu button beside the address, or Share if you see it.", picture: iosMenu },
  { text: "Tap Share.", picture: iosShare },
  { text: "Tap View More.", picture: iosMore },
  { text: "Tap Add to Home Screen, then Add.", picture: iosAdd },
];
</script>

<template>
  <div
    v-if="install.open && install.platform"
    class="modal modal-open modal-bottom sm:modal-middle"
  >
    <div class="modal-box bg-base-200 text-center">
      <button
        type="button"
        class="btn btn-circle btn-ghost absolute top-2 right-2 text-xl font-black"
        aria-label="Close"
        @click="closeInstall"
      >
        ✕
      </button>
      <h2 class="px-8 text-3xl font-black text-primary">Play full screen!</h2>
      <p class="mt-2 text-lg font-extrabold">
        Add Couch Games to your home screen: a bigger controller, with no browser bars in the way.
      </p>

      <ol v-if="install.platform === 'ios'" class="mt-4 flex flex-col gap-4 text-left">
        <li v-for="(step, i) in iosSteps" :key="step.picture">
          <p class="font-extrabold">{{ i + 1 }}. {{ step.text }}</p>
          <img :src="step.picture" :alt="step.text" class="mt-2 w-full rounded-box" />
        </li>
        <li class="font-extrabold">
          5. Open <b>Couch Games</b> from your home screen<template v-if="code">
            and type <b class="tracking-widest text-primary">{{ code }}</b></template
          >.
        </li>
      </ol>

      <button
        v-else-if="install.canPrompt"
        type="button"
        class="btn btn-primary btn-xl mt-4 w-full rounded-full font-black shadow-(--toy-shadow) active:translate-y-1 active:shadow-none"
        @click="promptInstall"
      >
        Install
      </button>

      <ol v-else class="mt-4 flex flex-col gap-4 text-left">
        <li>
          <p class="font-extrabold">1. Tap the <b>⋮</b> menu in your browser.</p>
          <svg
            viewBox="0 0 300 56"
            class="mt-2 w-full"
            role="img"
            aria-label="The menu button, top right"
          >
            <rect width="300" height="56" rx="12" fill="#fdfaf2" />
            <rect x="12" y="10" width="228" height="36" rx="18" fill="#f4ead0" />
            <text x="30" y="33" font-size="14" fill="#3b2418">Couch Games</text>
            <circle cx="274" cy="28" r="20" fill="#f2c230" />
            <path
              d="M274 18v.1M274 28v.1M274 38v.1"
              stroke="#3b2418"
              stroke-width="6"
              stroke-linecap="round"
            />
          </svg>
        </li>
        <li>
          <p class="font-extrabold">2. Choose <b>Add to Home screen</b> or <b>Install app</b>.</p>
          <svg
            viewBox="0 0 300 130"
            class="mt-2 w-full"
            role="img"
            aria-label="Add to Home screen in the menu"
          >
            <rect width="300" height="130" rx="12" fill="#fdfaf2" />
            <g font-size="15" fill="#3b2418">
              <text x="52" y="32">New tab</text>
              <rect x="8" y="46" width="284" height="38" rx="10" fill="#f2c230" />
              <text x="52" y="70" font-weight="bold">Add to Home screen</text>
              <text x="52" y="112">Settings</text>
            </g>
            <path
              d="M26 27h12M32 21v12M26 107h12M24 57h16v16H24zM32 61v8M28 65h8"
              fill="none"
              stroke="#3b2418"
              stroke-width="2"
            />
          </svg>
        </li>
      </ol>

      <button
        type="button"
        class="btn btn-ghost mt-4 rounded-full font-extrabold"
        @click="closeInstall"
      >
        Play in the browser
      </button>
    </div>
  </div>
</template>
