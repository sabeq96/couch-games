import { expect, it } from "vite-plus/test";
import { generateHostCode, peerIdForCode } from "./code.ts";

it("generates 4 chars from the alphabet", () => {
  for (let i = 0; i < 100; i++) {
    expect(generateHostCode()).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/);
  }
});
it("is deterministic with injected random", () => expect(generateHostCode(() => 0)).toBe("AAAA"));
it("peerIdForCode prefixes and uppercases", () =>
  expect(peerIdForCode("ab2c")).toBe("couch-games-AB2C"));
