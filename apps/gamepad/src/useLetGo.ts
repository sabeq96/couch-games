import { onMounted, onUnmounted } from "vue";

/** Lets go of a held control when the page is hidden, loses focus or goes away: a lifted finger never reaches it then. */
export function useLetGo(letGo: () => void): void {
  function onVisibility() {
    if (document.visibilityState === "hidden") {
      letGo();
    }
  }

  onMounted(() => {
    window.addEventListener("blur", letGo);
    document.addEventListener("visibilitychange", onVisibility);
  });
  onUnmounted(() => {
    window.removeEventListener("blur", letGo);
    document.removeEventListener("visibilitychange", onVisibility);
    letGo();
  });
}
