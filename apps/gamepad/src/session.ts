import { computed, reactive } from "vue";
import { joinHost } from "@couch/net";
import type { HostMessage, PhoneLink } from "@couch/net";
import type { AimInput, ButtonInput, DpadInput, StickInput } from "@couch/games";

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

/** Joining again after the connection was lost, in ms. A phone's Wi-Fi needs a moment after waking. */
const REJOIN = { attempts: 5, pause: 2000, answer: 2000 };

let link: PhoneLink | undefined;
let roomCode = "";
/** Runs out when the launcher does not answer. */
let unanswered: ReturnType<typeof setTimeout> | undefined;
let toastTimer: ReturnType<typeof setTimeout> | undefined;

function showToast(message: string) {
  state.toast = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (state.toast = null), 4000);
}

function leave(status: "join" | "connecting") {
  clearTimeout(unanswered);
  link?.close();
  link = undefined;
  state.status = status;
  state.room = null;
  state.layout = null;
}

function handle(msg: HostMessage) {
  if (msg.type === "welcome") {
    clearTimeout(unanswered);
    state.playerId = msg.playerId;
  } else if (msg.type === "room") {
    state.room = msg;
  } else if (msg.type === "layout") {
    state.layout = msg.layout;
  } else {
    leave("join");
    showToast(msg.message);
  }
}

export async function join(code: string, name: string): Promise<void> {
  if (state.status !== "join") {
    return;
  }
  state.status = "connecting";
  state.name = name;
  localStorage.setItem("couch-name", name);
  try {
    await connect(code);
  } catch (error) {
    state.status = "join";
    showToast(error instanceof Error ? error.message : "Connection failed");
  }
}

async function connect(code: string): Promise<void> {
  const joined = await joinHost(code);
  joined.onMessage(handle);
  joined.onClose(() => {
    if (link === joined) {
      void rejoin();
    }
  });
  link = joined;
  roomCode = code;
  joined.send({ type: "join", name: state.name });
  state.status = "joined";
}

/** The launcher gives a name its player back, so a lost phone only has to join as before. */
async function rejoin(): Promise<void> {
  leave("connecting");
  for (let attempt = 1; attempt <= REJOIN.attempts; attempt++) {
    await seen();
    try {
      await connect(roomCode);
      return;
    } catch {
      await new Promise((resolve) => {
        setTimeout(resolve, REJOIN.pause);
      });
    }
  }
  state.status = "join";
  showToast("Disconnected — join again with the same name");
}

/** Waits until someone looks at the phone: in a pocket it would only fail, or take the name back. */
function seen(): Promise<void> {
  return new Promise((resolve) => {
    const look = () => {
      if (document.visibilityState === "visible") {
        document.removeEventListener("visibilitychange", look);
        resolve();
      }
    };
    document.addEventListener("visibilitychange", look);
    look();
  });
}

// A connection can die while the phone sleeps, and neither end notices for a while. So a phone that
// wakes up asks whether it is still in.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && state.status === "joined") {
    clearTimeout(unanswered);
    unanswered = setTimeout(() => void rejoin(), REJOIN.answer);
    link?.send({ type: "join", name: state.name });
  }
});

/** Only the newest place of a moving stick or aim counts. Letting go of the stick has to arrive. */
function latestOf(data: Parameters<typeof sendInput>[0]): string | undefined {
  if ("stick" in data) {
    return data.stick.x === 0 && data.stick.y === 0 ? undefined : "stick";
  }
  return "aim" in data ? "aim" : undefined;
}

export function sendInput(data: StickInput | AimInput | ButtonInput | DpadInput): void {
  link?.input(data, latestOf(data));
}

export function quit(): void {
  link?.send({ type: "quit" });
}

export const isLeader = computed(
  () => state.playerId !== null && state.room?.leaderId === state.playerId,
);
