import { describe, expect, it } from "vite-plus/test";
import { FLIPSIDE } from "./config.ts";
import type { Kind } from "./config.ts";
import { HEADINGS, SIDE, apart } from "./hex.ts";
import type { FlipsideMatch } from "./match.ts";
import { empty, field, press, run, send, stand, started } from "./testing.ts";
import { pickFoe } from "./units.ts";

const types = (events: ReturnType<typeof run>) => events.map((e) => e.type);
const near = (match: FlipsideMatch, id: string) => match.board.at(match.king(id)!.pos)!;

const mine = () => {
  const match = field();
  const tile = empty(match);
  tile.place = "gold_mine";
  stand(match, "a", tile);
  return { match, tile };
};

const tavern = () => {
  const match = field();
  const tile = empty(match);
  tile.place = "tavern";
  return { match, king: stand(match, "a", tile) };
};

const attack = () => {
  const match = field();
  const castle = match.castles.find((c) => c.owner === "b")!;
  const i = castle.tile.next.findIndex((t) => t && !t.next.includes(null));
  const king = stand(match, "a", castle.tile.next[i]!);
  const [x, y] = [-HEADINGS[i].x, -HEADINGS[i].y];
  const wave = (health = 1e6) => {
    for (let n = 0; n < 5; n++) {
      match.join("a", "spearman", king.pos.x, king.pos.y).health = health;
    }
    send(match, "a", x * 0.7, y * 0.7);
  };
  return { match, castle, wave };
};

const trade = () => {
  const match = field();
  const mine = empty(match, 2, 0);
  Object.assign(mine, { place: "gem_mine", owner: "a", gems: 2 });
  return { match, mine, wagon: match.caravans.find((c) => c.owner === "a")! };
};

const duel = (a: Kind, b: Kind, ground: "grass" | "woods" | "hills" | "road" = "grass") => {
  const match = field();
  const tile = empty(match);
  [tile, ...tile.next].forEach((t) => (t!.ground = ground));
  const { x, y } = tile.at;
  Object.assign(match.king("a")!, { pos: { x: x - 2, y } });
  Object.assign(match.king("b")!, { pos: { x: x + 2, y } });
  const one = match.join("a", a, x - 2, y);
  match.join("b", b, x + 2, y);
  run(match, 30, () => match.units.length === 1);
  expect(match.units).toEqual([one]);
  return one.health;
};

describe("a king", () => {
  it("turns over a face-down hex by walking against it", () => {
    const match = field();
    const tile = empty(match);
    const king = stand(match, "a", tile);
    const dark = tile.next[0]!;
    dark.faceUp = false;
    dark.age = 0;
    match.input("a", { stick: { x: 1, y: 0 } });
    expect(types(run(match, 2))).toContain("flip");
    expect(dark.faceUp).toBe(true);
    run(match, 1);
    expect(king.pos.x).toBeGreaterThan(tile.at.x + SIDE);
  });

  it("keeps to the planks of a bridge", () => {
    const match = field();
    const tile = match.board.hoard;
    Object.assign(tile, { ground: "river", bridge: true, deck: 0 });
    stand(match, "a", tile);
    match.input("a", { stick: { x: 0, y: 1 } });
    run(match, 2);
    const { pos } = match.king("a")!;
    expect(match.board.at(pos)).toBe(tile);
    expect(pos.y - tile.at.y).toBeCloseTo(0.8);
    // Nor does one step onto it over its side.
    stand(match, "a", tile.next[1]!);
    match.input("a", { stick: { x: -HEADINGS[1].x, y: -HEADINGS[1].y } });
    run(match, 2);
    expect(match.board.at(match.king("a")!.pos)).not.toBe(tile);
  });

  it("is stopped by mountains and the river, not by bridges", () => {
    for (const [ground, bridge, passes] of [
      ["mountain", false, false],
      ["river", false, false],
      ["river", true, true],
    ] as const) {
      const match = field();
      const tile = empty(match);
      stand(match, "a", tile);
      Object.assign(tile.next[0]!, { ground, bridge });
      match.input("a", { stick: { x: 1, y: 0 } });
      run(match, 0.9);
      expect(near(match, "a") === tile.next[0]).toBe(passes);
    }
  });

  it("starts with one unit of each kind", () => {
    const kinds = started()
      .party("a")
      .map((u) => u.kind);
    expect(new Set(kinds)).toEqual(new Set(["spearman", "archer", "cavalry"]));
  });

  it("gets a free spearman only with no units at all", () => {
    const match = field();
    const king = match.king("a")!;
    king.alone = 0;
    match.join("a", "archer", king.pos.x, king.pos.y);
    run(match, FLIPSIDE.free + 1);
    expect(match.party("a")).toHaveLength(1);
    match.units = [];
    run(match, FLIPSIDE.free + 0.1);
    expect(match.party("a").map((u) => u.kind)).toEqual(["spearman"]);
  });
});

describe("orders", () => {
  it("sends units with a drag, calls them back with a tap", () => {
    const match = field();
    const king = stand(match, "a", empty(match));
    const unit = match.join("a", "spearman", king.pos.x, king.pos.y);
    send(match, "a", 1, 0);
    run(match, 3);
    expect(apart(unit.pos, king.pos)).toBeGreaterThan(FLIPSIDE.send - 1.5);
    press(match, "a", "a");
    run(match, 3);
    expect(apart(unit.pos, king.pos)).toBeLessThan(2.5);
  });

  it("brings sent units back when the king goes far away", () => {
    const match = field();
    const king = stand(match, "a", empty(match));
    const unit = match.join("a", "spearman", king.pos.x, king.pos.y);
    send(match, "a", 0, 0.5);
    run(match, 1);
    match.input("a", { stick: { x: 1, y: 0.2 } });
    run(match, 5);
    expect(unit.order.type).toBe("follow");
  });

  it("leaves a guard with X, which stays and counts, and picks it up again", () => {
    const match = field();
    const tile = empty(match);
    const king = stand(match, "a", tile);
    const unit = match.join("a", "spearman", king.pos.x, king.pos.y);
    press(match, "a", "x");
    match.input("a", { stick: { x: 1, y: 0 } });
    run(match, 5);
    expect(match.board.at(unit.pos)).toBe(tile);
    expect(match.party("a")).toHaveLength(1);
    match.input("a", { stick: { x: 0, y: 0 } });
    stand(match, "a", tile);
    press(match, "a", "x");
    expect(unit.order.type).toBe("follow");
  });
});

describe("fights", () => {
  it("go round: spearman, cavalry, archer, on any ground", () => {
    for (const ground of ["grass", "woods", "hills", "road"] as const) {
      duel("spearman", "cavalry", ground);
      duel("cavalry", "archer", ground);
      duel("archer", "spearman", ground);
    }
  });

  it("are helped by the right ground", () => {
    expect(duel("archer", "spearman", "hills")).toBeGreaterThanOrEqual(
      duel("archer", "spearman", "grass"),
    );
    expect(duel("archer", "spearman", "woods")).toBeLessThan(duel("archer", "spearman", "grass"));
  });

  it("send cavalry at archers and others at the closest", () => {
    const match = field();
    const spear = match.join("b", "spearman", 1, 0);
    const bow = match.join("b", "archer", 3, 0);
    const me = { pos: { x: 0, y: 0 } };
    const pick = (kind: Kind) => pickFoe({ ...me, kind }, [spear, bow], me.pos, "grass");
    expect(pick("cavalry")).toBe(bow);
    expect(pick("spearman")).toBe(spear);
    expect(pick("archer")).toBe(spear);
  });
});

describe("places", () => {
  it("are taken in 3 s by a unit, not by a king", () => {
    const { match, tile } = mine();
    run(match, 4);
    expect(tile.owner).toBe(null);
    match.join("a", "spearman", tile.at.x, tile.at.y);
    run(match, FLIPSIDE.capture - 0.2);
    expect(tile.owner).toBe(null);
    run(match, 0.4);
    expect(tile.owner).toBe("a");
  });

  it("are nobody's while two kings have units there", () => {
    const { match, tile } = mine();
    const { x, y } = tile.at;
    match.join("a", "spearman", x - 1.5, y).health = 1e6;
    const foe = match.join("b", "spearman", x + 1.5, y);
    foe.health = 1e6;
    stand(match, "b", tile);
    run(match, 6);
    expect(tile.owner).toBe(null);
    foe.health = 0;
    run(match, 3.5);
    expect(tile.owner).toBe("a");
  });

  it("pay gold up to the cap", () => {
    const { match, tile } = mine();
    tile.owner = "a";
    run(match, FLIPSIDE.gold.every * 5);
    expect(match.king("a")!.gold).toBeCloseTo(FLIPSIDE.gold.start + 5, 1);
    run(match, 200);
    expect(match.king("a")!.gold).toBe(FLIPSIDE.gold.most);
  });

  it("heal with the barracks, only out of a fight", () => {
    const { match, tile } = mine();
    tile.place = "barracks";
    tile.owner = "a";
    const unit = match.join("a", "archer", tile.at.x, tile.at.y);
    unit.health = 5;
    run(match, FLIPSIDE.barracks.calm);
    expect(unit.health).toBeCloseTo(5, 1);
    run(match, 4);
    expect(unit.health).toBeGreaterThan(6.5);
  });
});

describe("hiring", () => {
  it("opens with B, picks with the stick, pays with A and closes with B", () => {
    const { match, king } = tavern();
    press(match, "a", "b");
    expect(king.menu).not.toBe(null);
    match.input("a", { stick: { x: 1, y: 0 } });
    match.input("a", { stick: { x: 0.9, y: 0 } }); // still the same push
    const { x } = king.pos;
    run(match, 1);
    expect(king.pos.x).toBe(x);
    press(match, "a", "a");
    expect(match.party("a").map((u) => u.kind)).toEqual(["cavalry"]);
    expect(king.gold).toBe(FLIPSIDE.gold.start - FLIPSIDE.price.cavalry);
    press(match, "a", "a"); // no gold left
    expect(match.party("a")).toHaveLength(1);
    press(match, "a", "b");
    expect(king.menu).toBe(null);
  });

  it("puts the new unit in place of the most hurt when full", () => {
    const { match, king } = tavern();
    king.gold = 30;
    const units = Array.from({ length: 5 }, () =>
      match.join("a", "archer", king.pos.x, king.pos.y),
    );
    units[3].health = 2;
    press(match, "a", "b");
    press(match, "a", "a");
    expect(match.party("a")).toHaveLength(5);
    expect(match.units).not.toContain(units[3]);
  });

  it("takes along a wanderer for free, if there is room", () => {
    const match = field();
    const tile = empty(match);
    const king = stand(match, "a", tile);
    const wanderer = {
      id: 99,
      kind: "archer" as const,
      pos: { ...tile.at },
      before: { ...tile.at },
      to: tile,
    };
    match.wanderers = [wanderer];
    const units = Array.from({ length: 5 }, () =>
      match.join("a", "archer", king.pos.x, king.pos.y),
    );
    press(match, "a", "b");
    expect(match.wanderers).toHaveLength(1);
    units[0].health = 0;
    run(match, 0.1);
    press(match, "a", "b");
    expect(match.party("a")).toHaveLength(5);
    expect(king.gold).toBe(FLIPSIDE.gold.start);
  });
});

describe("getting around", () => {
  it("goes through the tunnel with the units beside, and turns over the far end", () => {
    const match = field();
    const [from, to] = [empty(match, 2, 0), empty(match, 2, 20)];
    from.place = "tunnel";
    Object.assign(to, { place: "tunnel", faceUp: false, age: 0 });
    const king = stand(match, "a", from);
    const unit = match.join("a", "spearman", king.pos.x, king.pos.y);
    press(match, "a", "b");
    run(match, FLIPSIDE.tunnel.wait - 0.2);
    expect(near(match, "a")).toBe(from);
    run(match, 0.4);
    expect(near(match, "a")).toBe(to);
    expect(match.board.at(unit.pos)).toBe(to);
    expect(to.faceUp).toBe(true);
  });

  it("rides the river in a boat and gets out on land", () => {
    const match = field();
    const tile = match.board.hoard.next[3]!.next[3]!;
    const river = [tile.next[1]!, tile.next[1]!.next[0]!];
    river.forEach((t) => (t.ground = "river"));
    const king = stand(match, "a", tile);
    king.pos.x += HEADINGS[1].x * (SIDE - 0.6);
    king.pos.y += HEADINGS[1].y * (SIDE - 0.6);
    const unit = match.join("a", "archer", king.pos.x, king.pos.y);
    press(match, "a", "b");
    expect(king.boat).toBe(true);
    match.input("a", { stick: { x: 1, y: 0 } });
    run(match, 2);
    expect(near(match, "a")).toBe(river[1]);
    match.input("a", { stick: { x: 0, y: 0 } });
    press(match, "a", "b");
    expect(king.boat).toBe(false);
    expect(near(match, "a").ground).toBe("grass");
    expect(unit.aboard).toBe(false);
    expect(match.board.at(unit.pos)!.ground).toBe("grass");
  });
});

describe("a castle", () => {
  it("loses its walls one after the other for good, then falls after 20 s", () => {
    const { match, castle, wave } = attack();
    wave();
    const events = run(match, 60, () => castle.walls[1] === 0);
    expect(events.filter((e) => e.type === "wall").map((e) => "left" in e && e.left)).toEqual([
      1, 0,
    ]);
    run(match, 10);
    expect(match.phase).toBe("play");
    run(match, 13);
    expect(castle.walls).toEqual([0, 0]);
    expect(match.winner).toEqual({ id: "a", how: "conquer" });
  });

  it("costs about 3 units for the outer wall and about 5 for the inner", () => {
    const { match, castle, wave } = attack();
    const lost = [0, 0];
    for (let trip = 0; trip < 8 && castle.walls[1] > 0; trip++) {
      match.units = [];
      wave(FLIPSIDE.unit.health);
      for (let i = 0; i < 1800 && match.units.length > 0 && castle.walls[1] > 0; i++) {
        const wall = castle.walls[0] > 0 ? 0 : 1;
        const { length } = match.units;
        match.update(FLIPSIDE.step);
        lost[wall] += length - match.units.length;
      }
    }
    expect(lost[0]).toBeGreaterThanOrEqual(2);
    expect(lost[0]).toBeLessThanOrEqual(4);
    expect(lost[1]).toBeGreaterThanOrEqual(4);
    expect(lost[1]).toBeLessThanOrEqual(6);
  });
});

describe("the dragon", () => {
  it("comes at minute 10; its gold is won by holding it in one go", () => {
    const match = field();
    const { hoard } = match.board;
    match.time = FLIPSIDE.dragon.at - 1;
    stand(match, "a", hoard);
    const unit = match.join("a", "spearman", hoard.at.x, hoard.at.y);
    expect(types(run(match, 1.1))).toContain("dragon");
    run(match, FLIPSIDE.dragon.hold / 2);
    const other = hoard.next[0]!;
    unit.pos = { ...other.at };
    stand(match, "a", other);
    run(match, 1);
    expect(hoard.taking).toBe(0);
    stand(match, "a", hoard);
    run(match, FLIPSIDE.dragon.hold - 1);
    expect(match.phase).toBe("play");
    run(match, 4);
    expect(match.winner).toEqual({ id: "a", how: "capture" });
  });
});

describe("a caravan", () => {
  it("brings gems from the king's mines to the bank, which then moves", () => {
    const { match, wagon } = trade();
    const { bank } = match;
    const events = run(match, 120, () => match.king("a")!.gems > 0);
    expect(match.king("a")!.gems).toBe(2);
    expect(types(events)).toEqual(expect.arrayContaining(["load", "deliver", "bank"]));
    expect(match.bank).not.toBe(bank);
    expect(wagon.gems).toBe(0);
  });

  it("wins with the fifth gem", () => {
    const { match } = trade();
    match.king("a")!.gems = FLIPSIDE.goal - 1;
    run(match, 120);
    expect(match.winner).toEqual({ id: "a", how: "collect" });
  });

  it("drives for whoever robs it, and its owner gets a new one", () => {
    const { match, wagon } = trade();
    run(match, 60, () => wagon.gems > 0);
    const { x, y } = wagon.pos;
    stand(match, "b", match.board.at(wagon.pos)!);
    match.join("b", "spearman", x, y);
    run(match, 3);
    expect(wagon.side).toBe("a"); // units that only follow leave it alone
    wagon.health = 1;
    match.king("b")!.pos = { ...wagon.pos };
    match.units[0].pos = { ...wagon.pos };
    send(match, "b", 0.2, 0);
    run(match, 3);
    expect(wagon.side).toBe("b");
    match.units = [];
    run(match, 120, () => match.king("b")!.gems > 0);
    expect(match.king("b")!.gems).toBe(2);
    expect(match.king("a")!.gems).toBe(0);
    expect(wagon.back).toBeGreaterThan(0);
    run(match, FLIPSIDE.caravan.back + 0.1);
    expect(wagon.back).toBe(0);
    expect(wagon.side).toBe("a");
  });

  it("waits until there is a way to the bank", () => {
    const { match, wagon } = trade();
    match.bank.faceUp = false;
    run(match, 120);
    expect(wagon.gems).toBeGreaterThan(0);
    match.bank.faceUp = true;
    match.board.version++;
    run(match, 60, () => match.king("a")!.gems > 0);
    expect(match.king("a")!.gems).toBeGreaterThan(0);
  });

  it("turns round when the bank moves away in front of it, and delivers once", () => {
    const { match, wagon } = trade();
    run(match, 120, () => wagon.toBank && match.board.at(wagon.pos) === match.bank);
    const load = wagon.gems;
    const other = empty(match, 2, 12);
    match.bank.place = null;
    other.place = "bank";
    match.bank = other;
    match.board.version++;
    run(match, 60, () => match.king("a")!.gems > 0);
    expect(match.king("a")!.gems).toBe(load);
  });
});

it("ignores what it does not understand", () => {
  const match = started();
  for (const data of [
    null,
    3,
    {},
    { stick: "x" },
    { button: "a" },
    { aim: { x: Number.NaN, y: 0 } },
  ]) {
    expect(() => match.input("a", data)).not.toThrow();
  }
  expect(() => match.input("nobody", { button: "a", down: true })).not.toThrow();
});
