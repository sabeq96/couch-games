import { describe, expect, it } from "vite-plus/test";
import { NO_COLOR, PLAYER_COLORS, playerColor } from "./colors.ts";

describe("player colours", () => {
  it("has six colours in slot order and grey for no slot", () => {
    expect(PLAYER_COLORS).toHaveLength(6);
    expect(playerColor(0)).toBe("#22D3EE");
    expect(playerColor(5)).toBe("#FF7A3D");
    expect(playerColor(null)).toBe("#6B7280");
    expect(NO_COLOR).toBe("#6B7280");
  });
});
