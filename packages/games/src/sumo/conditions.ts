export const SETTINGS = ["sunset", "lanterns", "snow"] as const;
export type Setting = (typeof SETTINGS)[number];

/** Picks a match's setting at random; it changes only the look. */
export function pickSetting(random: () => number): Setting {
  return SETTINGS[Math.floor(random() * SETTINGS.length)];
}
