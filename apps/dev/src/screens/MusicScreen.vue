<script setup lang="ts">
import { onUnmounted, ref, shallowRef, watch } from "vue";
import { sounds } from "@couch/games/sound";
import {
  LIGHTS,
  applyVolumes,
  play,
  playEffect,
  player,
  runEngine,
  stop,
  toggleFaster,
} from "../player.ts";
import Cassette from "./Cassette.vue";

const tape = shallowRef(sounds.find((s) => s.id === player.playing) ?? sounds[0]);
const engines = sounds.filter((s) => s.engine);
const speed = ref(0);

const colorOf = (id: string) => `var(--${id}, var(--gold))`;

function put(sound: (typeof sounds)[number]) {
  tape.value = sound;
  play(sound.id);
}
watch(() => [player.music, player.effects], applyVolumes);
onUnmounted(() => {
  stop(); // sound is heard only here
  if (speed.value > 0) {
    runEngine(engines[0], 0);
  }
});
</script>

<template>
  <section class="deck">
    <div class="player">
      <Cassette
        :name="tape.song.name"
        :color="colorOf(tape.id)"
        :turning="player.playing === tape.id"
      />
      <div class="keys">
        <button v-if="player.playing === tape.id" class="play" @click="stop">Stop</button>
        <button v-else class="play" @click="play(tape.id)">Play</button>
        <button
          class="faster"
          :aria-pressed="player.faster"
          :disabled="!player.playing"
          @click="toggleFaster"
        >
          Speed up
        </button>
        <div class="lights">
          <span v-for="l in LIGHTS" :key="l"><i :class="{ lit: player.lit[l] }"></i>{{ l }}</span>
        </div>
      </div>
    </div>
    <div class="tapes">
      <button v-for="s in sounds" :key="s.id" :aria-pressed="s === tape" @click="put(s)">
        <span class="mini" :style="{ background: colorOf(s.id) }"></span>
        <span><b>{{ s.name }}: {{ s.song.name }}</b><small>{{ s.song.look }}</small></span>
      </button>
    </div>
  </section>

  <section class="effects">
    <h2>Sound effects</h2>
    <div class="mix">
      <label>Music volume<input v-model.number="player.music" type="range" /></label>
      <label>Effects volume<input v-model.number="player.effects" type="range" /></label>
      <label v-for="s in engines" :key="s.id"
        >{{ s.name }} engine: slide for speed<input
          v-model.number="speed"
          type="range"
          @input="runEngine(s, speed / 100)"
      /></label>
    </div>
    <div class="sets">
      <div v-for="s in sounds" :key="s.id">
        <h3>{{ s.name }}</h3>
        <div class="pads">
          <button
            v-for="(e, key) in s.effects"
            :key="key"
            :style="{ background: colorOf(s.id) }"
            @click="playEffect(s, key)"
          >
            {{ e.name }}
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
section {
  padding: clamp(20px, 3vw, 40px) max(16px, calc(50% - 540px));
}
.deck {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
  gap: 24px;
}
.player {
  display: grid;
  gap: 16px;
  padding: clamp(14px, 2.2vw, 24px);
  background: var(--linen);
  color: var(--wood);
  border-radius: 26px;
  box-shadow: 0 12px 0 rgb(0 0 0 / 0.28);
}
.keys {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}
.play {
  min-width: 110px;
  background: var(--gold);
  color: var(--wood);
  font-weight: 900;
}
.faster {
  background: var(--wood);
  color: var(--cream);
}
.faster[aria-pressed="true"] {
  background: var(--gold);
  color: var(--wood);
}
.faster:disabled {
  opacity: 0.4;
  cursor: default;
}
.lights {
  display: flex;
  gap: 14px;
  margin-left: auto;
  font-size: 14px;
}
.lights span {
  display: grid;
  justify-items: center;
  gap: 4px;
  text-transform: capitalize;
}
.lights i {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--timber);
  transition: background 0.25s;
}
.lights i.lit {
  background: var(--brick);
  transition: none;
}
.tapes {
  display: grid;
  gap: 12px;
}
.tapes button {
  display: grid;
  grid-template-columns: 56px minmax(0, 1fr);
  gap: 14px;
  align-items: center;
  padding: 12px;
  text-align: left;
}
.tapes b,
.tapes small {
  display: block;
}
.tapes small {
  font-size: 14px;
  font-weight: 600;
}
.mini {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 10px;
  height: 38px;
  border-radius: 6px;
}
.mini::before,
.mini::after {
  content: "";
  width: 12px;
  height: 12px;
  border: 3px solid var(--wood);
  border-radius: 50%;
}
.effects {
  background: var(--teal);
}
.mix {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 32px;
  margin: 14px 0 20px;
}
.mix label {
  flex: 1 1 220px;
  max-width: 320px;
  font-size: 15px;
}
input {
  display: block;
  width: 100%;
  height: 40px;
  margin: 0;
  accent-color: var(--gold);
}
.sets {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr));
  gap: 24px 36px;
}
h3 {
  margin: 0 0 8px;
  font-size: 17px;
}
.pads {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.pads button {
  padding: 8px 6px;
  color: var(--wood);
}
.pads button:active {
  transform: translateY(3px);
}
@media (max-width: 680px) {
  .deck {
    grid-template-columns: minmax(0, 1fr);
  }
  .lights {
    justify-content: space-between;
    width: 100%;
    margin-left: 0;
  }
}
</style>
