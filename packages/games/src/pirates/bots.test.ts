import { describe, expect, it } from "vite-plus/test";
import { PLAYER_COLORS } from "../colors.ts";
import { botPlayers, createBots } from "./bots.ts";
import { LAYOUTS, LAYOUT_IDS } from "./sea.ts";
import { get, place, seeded, started } from "./testing.ts";

it("gives bots names and colours nobody has", () => {
  const [first] = botPlayers(1, []);
  const bots = botPlayers(3, [first.name, first.color]);
  const all = [first, ...bots];
  expect(new Set(all.map((b) => b.name)).size).toBe(4);
  expect(new Set(all.map((b) => b.color)).size).toBe(4);
  expect(all.every((b) => PLAYER_COLORS.includes(b.color))).toBe(true);
  expect(new Set(bots.map((b) => b.id)).size).toBe(3);
});

describe.each(LAYOUT_IDS)("on %s", (layout) => {
  it("reaches a chest behind any island within 15 s", () => {
    for (const { pos, radius } of LAYOUTS[layout].islands) {
      const m = started(["a"], layout);
      const drive = createBots(m, ["a"], seeded(4));
      const side = pos.x > 0 ? 1 : -1; // from the middle's side to the far one
      place(m, "a", pos.x - side * (radius + 4), pos.y);
      m.chests.forEach((c, i) => {
        c.pos = i === 2 ? { x: pos.x + side * (radius + 2), y: pos.y } : { x: 0, y: 500 };
      });
      for (let t = 0; t < 15 && m.chests[2].holder === null; t += 1 / 60) {
        drive(1 / 60);
        m.update(1 / 60);
      }
      expect(m.chests[2].holder).toBe("a");
    }
  });

  it("never stays in one place for 5 s", () => {
    const ids = ["a", "b", "c", "d"];
    for (let seed = 0; seed < 8; seed++) {
      const random = seeded(seed);
      const m = started(ids, layout, random);
      const drive = createBots(m, ids, random);
      const last = new Map(ids.map((id) => [id, { ...get(m, id).pos, time: 0 }]));
      let longest = 0;
      while (m.phase === "sail" && m.time < 480) {
        drive(1 / 60);
        m.update(1 / 60);
        for (const { id, pos, sunk } of m.ships) {
          const at = last.get(id)!;
          if (sunk > 0 || Math.hypot(pos.x - at.x, pos.y - at.y) > 1) {
            last.set(id, { ...pos, time: m.time });
          }
          longest = Math.max(longest, m.time - last.get(id)!.time);
        }
      }
      expect(longest).toBeLessThan(5);
    }
  }, 20_000);
});

it("fires and rams, only through the input of a player", () => {
  const m = started(["a", "b"], "bath", seeded(2));
  const sent: Array<string> = [];
  const input = m.input.bind(m);
  m.input = (id, data) => {
    sent.push(JSON.stringify(data));
    input(id, data);
  };
  const drive = createBots(m, ["a", "b"], seeded(2));
  const kinds = new Set<string>();
  for (let t = 0; t < 60; t += 1 / 60) {
    drive(1 / 60);
    m.update(1 / 60);
    for (const e of m.takeEvents()) {
      kinds.add(e.type === "hit" ? e.kind : e.type);
    }
  }
  expect([...kinds]).toEqual(expect.arrayContaining(["fire", "shot", "ram", "take"]));
  expect(sent.length).toBeLessThan((60 / 0.25) * 2 * 5);
});
