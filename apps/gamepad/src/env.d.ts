declare module "*.vue" {
  import type { DefineComponent } from "vue";
  const component: DefineComponent<object, object, unknown>;
  export default component;
}

/** App version from the root package.json, injected at build time. */
declare const __APP_VERSION__: string;

declare module "*.png" {
  const url: string;
  export default url;
}
