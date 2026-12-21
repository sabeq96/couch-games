import { describe, expect, it } from "vite-plus/test";
import { NO_COLOR, PLAYER_COLORS, playerColor } from "./colors.ts";

describe("player colours", () => {
  it("has ten distinct colours in slot order and grey for no slot", () => {
    expect(PLAYER_COLORS).toHaveLength(10);
    expect(new Set(PLAYER_COLORS).size).toBe(10);
    expect(playerColor(0)).toBe("#22D3EE");
    expect(playerColor(5)).toBe("#FF7A3D");
    expect(playerColor(null)).toBe("#6B7280");
    expect(NO_COLOR).toBe("#6B7280");
  });
});
