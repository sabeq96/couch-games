import { onScopeDispose, ref } from "vue";
import type { Ref } from "vue";

/** A touch screen held upright; a tall window on a computer is not. */
const UPRIGHT = "(orientation: portrait) and (pointer: coarse)";

export function useUpright(): Ref<boolean> {
  const query = window.matchMedia(UPRIGHT);
  const upright = ref(query.matches);
  const update = () => {
    upright.value = query.matches;
  };
  query.addEventListener("change", update);
  onScopeDispose(() => query.removeEventListener("change", update));
  return upright;
}
