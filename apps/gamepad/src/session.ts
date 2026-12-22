import { computed, reactive } from "vue";
import { joinHost } from "@couch/net";
import type { HostMessage, PhoneLink } from "@couch/net";
import type { DpadInput, KartInput, SmashInput, StickInput, TiltInput } from "@couch/games";

export const state = reactive<{
  status: "join" | "connecting" | "joined";
  playerId: string | null;
  name: string;
  room: Extract<HostMessage, { type: "room" }> | null;
  /** As the host sent it; App.vue shows the waiting screen for null or an unknown layout. */
  layout: string | null;
  toast: string | null;
}>({
  status: "join",
  playerId: null,
  name: localStorage.getItem("couch-name") ?? "",
  room: null,
  layout: null,
  toast: null,
});

let link: PhoneLink | undefined;
let toastTimer: ReturnType<typeof setTimeout> | undefined;

function showToast(message: string) {
  state.toast = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (state.toast = null), 4000);
}

function backToJoin(message: string) {
  link?.close();
  link = undefined;
  state.status = "join";
  state.room = null;
  state.layout = null;
  showToast(message);
}

function handle(msg: HostMessage) {
  if (msg.type === "welcome") {
    state.playerId = msg.playerId;
  } else if (msg.type === "room") {
    state.room = msg;
  } else if (msg.type === "layout") {
    state.layout = msg.layout;
  } else {
    backToJoin(msg.message);
  }
}

// iOS-only API, absent from the DOM typings (`prototype` keeps TS's weak-type check happy).
interface MotionPermissionApi {
  prototype?: unknown;
  requestPermission?: () => Promise<"granted" | "denied">;
}

export async function join(code: string, name: string): Promise<void> {
  if (state.status !== "join") {
    return;
  }
  state.status = "connecting";
  state.name = name;
  localStorage.setItem("couch-name", name);
  // iOS asks for motion access only from a tap, so this must run before any await.
  const motionApi: MotionPermissionApi | undefined =
    typeof DeviceOrientationEvent === "undefined" ? undefined : DeviceOrientationEvent;
  const motion = motionApi?.requestPermission?.();
  try {
    if ((await motion) === "denied") {
      showToast("Motion access is needed to play");
    }
  } catch {
    showToast("Motion access is needed to play");
  }
  try {
    const joined = await joinHost(code);
    joined.onMessage(handle);
    joined.onClose(() => {
      link = undefined;
      state.status = "join";
      state.room = null;
      state.layout = null;
      showToast("Disconnected — join again with the same name");
    });
    link = joined;
    joined.send({ type: "join", name });
    state.status = "joined";
  } catch (error) {
    state.status = "join";
    showToast(error instanceof Error ? error.message : "Connection failed");
  }
}

export function sendInput(data: TiltInput | SmashInput | DpadInput | KartInput | StickInput): void {
  link?.send({ type: "input", data });
}

export function quit(): void {
  link?.send({ type: "quit" });
}

export const isLeader = computed(
  () => state.playerId !== null && state.room?.leaderId === state.playerId,
);
