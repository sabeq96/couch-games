import { reactive } from "vue";
import { platformOf } from "./platform.ts";

/** Chrome's event behind an install button; not in the DOM types. */
interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
}

const isInstallPrompt = (event: Event): event is InstallPrompt => "prompt" in event;

const DISMISSED = "couch-install-dismissed";

const platform =
  typeof window === "undefined" ? null : platformOf(navigator.userAgent, navigator.maxTouchPoints);
/** Opened from the home screen, so there is nothing to install. */
const installed =
  platform !== null &&
  (matchMedia("(display-mode: standalone)").matches ||
    ("standalone" in navigator && navigator.standalone === true));

export const install = reactive({
  /** Null on a computer and in the installed app. */
  platform: installed ? null : platform,
  open: platform !== null && !installed && localStorage.getItem(DISMISSED) === null,
  /** True once Chrome lets the page install itself, which can take half a minute. */
  canPrompt: false,
});

let prompt: InstallPrompt | undefined;

if (install.platform === "android") {
  window.addEventListener("beforeinstallprompt", (event) => {
    if (isInstallPrompt(event)) {
      event.preventDefault();
      prompt = event;
      install.canPrompt = true;
    }
  });
  window.addEventListener("appinstalled", closeInstall);
}

export function closeInstall(): void {
  install.open = false;
  localStorage.setItem(DISMISSED, "1");
}

export async function promptInstall(): Promise<void> {
  // Chrome allows one prompt per event.
  install.canPrompt = false;
  await prompt?.prompt();
}
