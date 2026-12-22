// The values of DESIGN.md, for code that draws. `theme.css` holds the same ones for pages.

export const PALETTE = {
  cream: "#fff3d6",
  rim: "#fdfaf2",
  linen: "#f4ead0",
  timber: "#d2a66b",
  bark: "#7a4a28",
  wood: "#3b2418",
  gold: "#f2c230",
  honey: "#ffd66b",
  brass: "#d9a520",
  brick: "#a8432f",
  amber: "#e0803e",
  aqua: "#58bccb",
  foam: "#a5e6e4",
  blue: "#4a7fb0",
  leaf: "#4f8a42",
  sprout: "#80ad4a",
  sage: "#5f9c86",
  blush: "#d9939b",
  page: "#1f5c5a",
} as const;

export const FONT = '"Nunito", ui-rounded, "Arial Rounded MT Bold", system-ui, sans-serif';

/** One warm sun from above and a side, and a strong fill from the sky. */
export const LIGHT = {
  sun: "#fff0d8",
  sunStrength: 2.6,
  above: "#ffffff",
  below: "#9fd0d0",
  skyStrength: 1.5,
  exposure: 1.2,
} as const;

/** Matte plastic and painted wood. */
export const ROUGHNESS = 0.65;
