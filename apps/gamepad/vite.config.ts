import tailwindcss from "@tailwindcss/vite";
import vue from "@vitejs/plugin-vue";
import { defineConfig, lazyPlugins } from "vite-plus";
import rootPackage from "../../package.json" with { type: "json" };

// One version for both apps, from the root package.json. Dev builds get a -dev suffix.
const { version } = rootPackage;

export default defineConfig(({ command }) => ({
  base: "/couch-games/gamepad/",
  define: { __APP_VERSION__: JSON.stringify(command === "serve" ? `${version}-dev` : version) },
  plugins: lazyPlugins(() => [vue(), tailwindcss()]),
  test: { environment: "./src/browserBuild.ts" },
  server: { port: 5174, strictPort: true },
}));
