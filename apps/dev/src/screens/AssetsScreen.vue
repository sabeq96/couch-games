<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, shallowRef, useTemplateRef } from "vue";
import {
  ASSETS,
  ASSET_USERS,
  createAssetViewer,
  createThumbnailer,
  loadAsset,
} from "@couch/games/assets";
import type { AssetEntry, AssetViewer, LoadedAsset } from "@couch/games/assets";

const search = ref("");
const user = ref("");
const shown = computed(() =>
  ASSETS.filter(
    (a) =>
      a.name.includes(search.value.trim().toLowerCase().replaceAll(" ", "_")) &&
      (!user.value || a.usedBy.includes(user.value)),
  ),
);
const pictures = reactive<Record<string, string>>({});
const picked = shallowRef<AssetEntry>(ASSETS[0]);
const details = shallowRef<LoadedAsset | null>(null);
const hidden = reactive(new Set<string>());
const cell = ref(0);
const failed = ref("");

const container = useTemplateRef<HTMLElement>("container");
let viewer: AssetViewer | null = null;
let gone = false;

const report = (name: string) => (error: unknown) => {
  console.error(error);
  failed.value = `${name} could not be loaded`;
};

async function pick(asset: AssetEntry) {
  picked.value = asset;
  details.value = null;
  failed.value = "";
  hidden.clear();
  const loaded = await loadAsset(asset.name);
  if (viewer && picked.value === asset) {
    details.value = loaded;
    cell.value = viewer.show(loaded);
  }
}

function toggle(part: string) {
  if (!hidden.delete(part)) {
    hidden.add(part);
  }
  viewer?.setVisible(part, !hidden.has(part));
}

/** One after another, so the page stays responsive while they come in. */
async function drawPictures() {
  const thumbnailer = createThumbnailer(192);
  for (const { name } of ASSETS) {
    try {
      const loaded = await loadAsset(name);
      if (gone) {
        break;
      }
      pictures[name] = thumbnailer.picture(loaded);
    } catch (error) {
      console.error(error); // its card stays without a picture
    }
  }
  thumbnailer.dispose();
}

const open = (asset: AssetEntry) => pick(asset).catch(report(asset.name));
const gameName = (id: string) => ASSET_USERS.find((g) => g.id === id)?.name ?? id;
const mm = (value: number) => Math.round(value);

onMounted(() => {
  viewer = createAssetViewer(container.value!);
  void open(picked.value);
  void drawPictures();
});
onUnmounted(() => {
  gone = true;
  viewer?.dispose();
  viewer = null;
});
</script>

<template>
  <div class="screen">
    <section class="list">
      <div class="bar">
        <input v-model="search" type="search" placeholder="Search" aria-label="Search assets" />
        <div class="group" role="group" aria-label="Used by">
          <button :aria-pressed="!user" @click="user = ''">All</button>
          <button
            v-for="g in ASSET_USERS"
            :key="g.id"
            :aria-pressed="user === g.id"
            @click="user = g.id"
          >
            {{ g.name }}
          </button>
        </div>
        <span class="count">{{ shown.length }} of {{ ASSETS.length }}</span>
      </div>
      <div class="grid">
        <button
          v-for="a in shown"
          :key="a.name"
          class="card"
          :aria-pressed="a === picked"
          @click="open(a)"
        >
          <img v-if="pictures[a.name]" :src="pictures[a.name]" alt="" />
          <span v-else class="blank"></span>
          {{ a.name }}
        </button>
      </div>
    </section>
    <aside>
      <div ref="container" class="view"></div>
      <div class="info">
        <h2>{{ picked.name }}</h2>
        <p>
          {{
            picked.usedBy.length
              ? `Used by ${picked.usedBy.map(gameName).join(", ")}`
              : "Not used by any game"
          }}
        </p>
        <p v-if="failed" role="alert">{{ failed }}</p>
        <template v-else-if="details">
          <p>
            {{ mm(details.size.x) }} × {{ mm(details.size.y) }} × {{ mm(details.size.z) }} mm (wide,
            deep, high) · {{ details.triangles.toLocaleString("en") }} triangles · floor squares of
            {{ cell }} mm
          </p>
          <ul>
            <li v-for="p in details.parts" :key="p.name">
              <label>
                <input type="checkbox" :checked="!hidden.has(p.name)" @change="toggle(p.name)" />
                <span class="swatch" :style="{ background: p.color }"></span>
                {{ p.name }}
                <code>{{ p.color }}</code>
              </label>
            </li>
          </ul>
        </template>
      </div>
    </aside>
  </div>
</template>

<style scoped>
.screen {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  height: 100%;
}
.list {
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
  padding: 10px 16px;
}
.group {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
input[type="search"] {
  font: inherit;
  min-height: 44px;
  padding: 0 12px;
  color: var(--cream);
  background: var(--wood);
  border: 0;
  border-radius: 12px;
}
.count {
  font-size: 14px;
  color: var(--linen);
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  grid-auto-rows: max-content;
  align-content: start;
  min-height: 0;
  gap: 8px;
  padding: 0 16px 16px;
  overflow: auto;
}
.card {
  display: grid;
  border-radius: 20px;
  justify-items: center;
  gap: 4px;
  padding: 8px;
  font-size: 13px;
  overflow-wrap: anywhere;
}
.card img,
.blank {
  width: 100%;
  aspect-ratio: 1;
}
aside {
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: var(--wood);
}
.view {
  flex: 1;
  min-height: 240px;
  overflow: hidden;
  cursor: grab;
}
.info {
  display: grid;
  gap: 6px;
  max-height: 45%;
  padding: 12px 16px;
  overflow: auto;
  font-size: 14px;
}
h2 {
  font-size: 18px;
}
ul {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  margin: 0;
  padding: 0;
  list-style: none;
}
label {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 32px;
  cursor: pointer;
}
.swatch {
  width: 14px;
  height: 14px;
  border-radius: 4px;
}
code {
  color: var(--linen);
}
@media (max-width: 800px) {
  .screen {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr) minmax(0, 1fr);
  }
  aside {
    order: -1;
  }
  .view {
    min-height: 160px;
  }
}
</style>
