import { createApp } from "vue";
import "./style.css";
import App from "./App.vue";
import { stayAwake } from "@couch/net";

stayAwake();
createApp(App).mount("#app");
