// Player colours shared by the launcher and every game. A player's slot indexes this list.
export const PLAYER_COLORS: ReadonlyArray<string> = [
  "#22D3EE", // cyan
  "#FF4FA3", // pink
  "#A3E635", // lime
  "#FBBF24", // amber
  "#A78BFA", // violet
  "#FF7A3D", // orange
];
export const NO_COLOR = "#6B7280"; // grey, for players without a slot

export function playerColor(slot: number | null): string {
  return (slot !== null && PLAYER_COLORS[slot]) || NO_COLOR;
}
