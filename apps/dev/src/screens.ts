import type { Component } from "vue";
import AssetsScreen from "./screens/AssetsScreen.vue";
import MusicScreen from "./screens/MusicScreen.vue";
import WorldsScreen from "./screens/WorldsScreen.vue";

/** The pages of the dev app. To add one, make its component and list it here. */
export const screens: Array<{ id: string; name: string; component: Component }> = [
  { id: "worlds", name: "Worlds", component: WorldsScreen },
  { id: "assets", name: "Assets", component: AssetsScreen },
  { id: "mixtape", name: "Mixtape", component: MusicScreen },
];
