import { describe, expect, test } from "vite-plus/test";
import { Room } from "./room.ts";

function joined(room: Room, ...names: Array<string>) {
  for (const n of names) {
    room.join(`c${n}`, n);
  }
}

describe("Room", () => {
  test("join appends in order", () => {
    const room = new Room();
    joined(room, "A", "B");
    expect(room.players.map((p) => p.name)).toEqual(["A", "B"]);
  });

  test("leader is first connected player, null when empty", () => {
    const room = new Room();
    expect(room.leader).toBeNull();
    joined(room, "A", "B");
    expect(room.leader?.name).toBe("A");
  });

  test("a name that is in takes over its player, whatever its case and spaces", () => {
    const room = new Room();
    joined(room, "Ann", "Bob");
    const ann = room.players[0];
    const res = room.join("c2", "  ann ");
    expect(res).toEqual({ ok: true, player: ann, replaced: "cAnn" });
    expect(room.players.map((p) => p.name)).toEqual(["Ann", "Bob"]);
    expect(ann?.connId).toBe("c2");
    expect(room.leader?.name).toBe("Ann");
    room.disconnect("cAnn"); // the old connection is noticed to be dead only now
    expect(ann?.connId).toBe("c2");
  });

  test("disconnect between games removes player and leader moves on", () => {
    const room = new Room();
    joined(room, "A", "B");
    room.disconnect("cA");
    expect(room.players.map((p) => p.name)).toEqual(["B"]);
    expect(room.leader?.name).toBe("B");
  });

  test("disconnect of unknown connId is a no-op", () => {
    const room = new Room();
    joined(room, "A");
    room.disconnect("nope");
    expect(room.players).toHaveLength(1);
  });

  test("in-game disconnect keeps slot with null connId and leader moves on", () => {
    const room = new Room();
    joined(room, "A", "B");
    room.startGame();
    room.disconnect("cA");
    expect(room.players).toHaveLength(2);
    expect(room.players[0]?.connId).toBeNull();
    expect(room.leader?.name).toBe("B");
  });

  test("in-game rejoin by name restores id and leadership", () => {
    const room = new Room();
    joined(room, "A", "B");
    const id = room.players[0]?.id;
    room.startGame();
    room.disconnect("cA");
    const res = room.join("cA2", "a");
    expect(res.ok).toBe(true);
    expect(room.players[0]?.id).toBe(id);
    expect(room.players[0]?.connId).toBe("cA2");
    expect(room.leader?.name).toBe("A");
    expect(room.byConn("cA2")?.id).toBe(id);
  });

  test("in-game join with a connected name takes over, a new name is game-running", () => {
    const room = new Room();
    joined(room, "A");
    room.startGame();
    expect(room.join("x", "A")).toMatchObject({ ok: true, replaced: "cA" });
    expect(room.join("y", "Z")).toEqual({ ok: false, error: "game-running" });
  });

  test("endGame drops disconnected players", () => {
    const room = new Room();
    joined(room, "A", "B");
    room.startGame();
    room.disconnect("cA");
    room.endGame();
    expect(room.inGame).toBe(false);
    expect(room.players.map((p) => p.name)).toEqual(["B"]);
  });

  test("slots are handed out in join order", () => {
    const room = new Room();
    joined(room, "A", "B", "C");
    expect(room.players.map((p) => p.slot)).toEqual([0, 1, 2]);
  });

  test("11th player is grey", () => {
    const room = new Room();
    joined(room, "A", "B", "C", "D", "E", "F", "W", "X", "Y", "Z", "G");
    expect(room.players[10]?.slot).toBeNull();
  });

  test("leaving between games frees the slot and the earliest grey player takes it", () => {
    const room = new Room();
    joined(room, "A", "B", "C", "D", "E", "F", "W", "X", "Y", "Z", "G", "H");
    room.disconnect("cB");
    room.disconnect("cD");
    expect(room.players.find((p) => p.name === "G")?.slot).toBe(1);
    expect(room.players.find((p) => p.name === "H")?.slot).toBe(3);
    expect(room.players.find((p) => p.name === "A")?.slot).toBe(0);
  });

  test("rejoining by name between games gets the old slot back when free", () => {
    const room = new Room();
    joined(room, "A", "B");
    room.disconnect("cA");
    room.join("cA2", "a");
    expect(room.players.find((p) => p.name === "a")?.slot).toBe(0);
  });

  test("rejoining gets the lowest free slot when the old one is taken", () => {
    const room = new Room();
    joined(room, "A", "B");
    room.disconnect("cA");
    room.join("cX", "X");
    room.join("cA2", "A");
    expect(room.players.find((p) => p.name === "A")?.slot).toBe(2);
  });

  test("in-game rejoin keeps the slot", () => {
    const room = new Room();
    joined(room, "A", "B");
    room.startGame();
    room.disconnect("cB");
    room.join("cB2", "B");
    expect(room.players[1]?.slot).toBe(1);
  });

  test("endGame frees slots of dropped players for grey players", () => {
    const room = new Room();
    joined(room, "A", "B", "C", "D", "E", "F", "W", "X", "Y", "Z", "G");
    room.startGame();
    room.disconnect("cA");
    room.endGame();
    expect(room.players.find((p) => p.name === "G")?.slot).toBe(0);
  });
});
