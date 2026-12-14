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

  test("name-taken is case-insensitive and trimmed; existing player untouched", () => {
    const room = new Room();
    room.join("c1", "Ann");
    const res = room.join("c2", "  ann ");
    expect(res).toEqual({ ok: false, error: "name-taken" });
    expect(room.players).toHaveLength(1);
    expect(room.players[0]?.connId).toBe("c1");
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

  test("in-game join with connected name is name-taken, new name is game-running", () => {
    const room = new Room();
    joined(room, "A");
    room.startGame();
    expect(room.join("x", "A")).toEqual({ ok: false, error: "name-taken" });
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
});
