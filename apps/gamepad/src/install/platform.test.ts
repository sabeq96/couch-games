import { expect, it } from "vite-plus/test";
import { platformOf } from "./platform.ts";

const ua = {
  iphone:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1",
  mac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15",
  android:
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36",
};

it.each([
  ["an iPhone", ua.iphone, 5, "ios"],
  ["an iPad that says it is a Mac", ua.mac, 5, "ios"],
  ["a Mac", ua.mac, 0, null],
  ["an Android phone", ua.android, 5, "android"],
])("tells %s", (_name, userAgent, touchPoints, platform) => {
  expect(platformOf(userAgent, touchPoints)).toBe(platform);
});
