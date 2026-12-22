/** Test environment: components compile as for the browser, but there is no DOM. */
export default {
  name: "browser-build",
  viteEnvironment: "client",
  setup: () => ({ teardown: () => {} }),
};
