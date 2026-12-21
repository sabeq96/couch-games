import { createApp } from "vue";
import "./style.css";
import App from "./App.vue";

// Development only: fly around the kart track without players.
if (import.meta.env.DEV && new URLSearchParams(location.search).has("kart-preview")) {
  const { startKartPreview } = await import("@couch/games/kart-preview");
  startKartPreview(document.querySelector<HTMLElement>("#app")!);
} else {
  createApp(App).mount("#app");
}
