import { computed } from "vue";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import type { GameDefinition, GameInstance } from "@couch/games";
import type { HostMessage } from "@couch/net";
import { createSession } from "./session.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const stubGame = (id: string): GameDefinition => ({
  id,
  name: id,
  minPlayers: 1,
  maxPlayers: 4,
  controller: "stick",
  manual: "",
  box: { color: "#000000", art: "none" },
  create: () => ({ input: () => {}, stop: () => {} }),
});

function setup(maxPlayers = 2) {
  const sent: Array<{ connId: string; msg: HostMessage }> = [];
  const host = { send: (connId: string, msg: HostMessage) => void sent.push({ connId, msg }) };
  const input = vi.fn();
  const stop = vi.fn();
  const instance: GameInstance = { input, stop };
  const game: GameDefinition = {
    id: "g",
    name: "G",
    minPlayers: 2,
    maxPlayers,
    controller: "stick",
    manual: "",
    box: { color: "#000000", art: "none" },
    create: () => instance,
  };
  const session = createSession(host, [game]);
  const join = (connId: string, name: string) =>
    session.handleMessage(connId, { type: "join", name });
  const last = (connId: string, type: HostMessage["type"]) =>
    sent.filter((s) => s.connId === connId && s.msg.type === type).at(-1)?.msg;
  const press = (connId: string, button: "a" | "b") =>
    session.handleMessage(connId, { type: "input", data: { button } });
  const toGame = () => {
    press("c1", "a");
    session.attachGame(instance);
  };
  return { sent, session, input, stop, join, last, press, toGame };
}

describe("session", () => {
  test("join sends welcome then room; layouts dpad for leader, null for others", () => {
    const { sent, session, join, last } = setup();
    join("c1", "A");
    join("c2", "B");
    const first = sent.filter((s) => s.connId === "c1").map((s) => s.msg.type);
    expect(first.slice(0, 2)).toEqual(["welcome", "room"]);
    expect(last("c1", "layout")).toEqual({ type: "layout", layout: "dpad" });
    expect(last("c2", "layout")).toEqual({ type: "layout", layout: null });
    expect(last("c1", "room")).toMatchObject({
      leaderId: session.room.leader?.id,
      inGame: false,
    });
  });

  test("the same name on another phone takes over the pad mid-game, and the old phone is told", () => {
    const { session, join, toGame, last, input } = setup();
    join("c1", "A");
    join("c2", "B");
    toGame();
    const id = session.room.players[0]?.id;
    join("c9", "a");
    expect(last("c9", "welcome")).toEqual({ type: "welcome", playerId: id });
    expect(last("c9", "layout")).toEqual({ type: "layout", layout: "stick" });
    expect(last("c1", "error")).toEqual({
      type: "error",
      message: "Your name joined on another phone",
    });
    session.handleMessage("c1", { type: "input", data: { button: "a" } });
    expect(input).not.toHaveBeenCalled();
    session.handleMessage("c9", { type: "input", data: { button: "a" } });
    expect(input).toHaveBeenCalledWith(id, { button: "a" });
    session.handleDisconnect("c1");
    expect(session.room.players[0]?.connId).toBe("c9");
  });

  test("answers a phone that asks again whether it is in", () => {
    const { session, sent, join } = setup();
    join("c1", "A");
    sent.length = 0;
    join("c1", "A");
    expect(sent).toEqual([
      { connId: "c1", msg: { type: "welcome", playerId: session.room.players[0]?.id } },
    ]);
  });

  test("messages from unjoined conn and disconnect of unknown conn are ignored", () => {
    const { session, press } = setup();
    press("zz", "a");
    session.handleMessage("zz", { type: "quit" });
    session.handleDisconnect("zz");
    expect(session.state.screen).toBe("home");
  });

  test("non-leader and malformed input ignored on home", () => {
    const { session, join, press } = setup();
    join("c1", "A");
    join("c2", "B");
    press("c2", "a");
    expect(session.state.screen).toBe("home");
    for (const data of [null, "a", { button: "x" }, { dpad: "diag" }, {}, 5]) {
      session.handleMessage("c1", { type: "input", data });
    }
    expect(session.state.screen).toBe("home");
  });

  test("leader A on home starts the focused game once minPlayers joined", () => {
    const { session, join, press, last } = setup();
    join("c1", "A");
    expect(session.canStart("g")).toBe(false);
    press("c1", "a");
    expect(session.state.screen).toBe("home");
    join("c2", "B");
    expect(session.canStart("g")).toBe(true);
    press("c1", "a");
    expect(session.state.screen).toBe("game");
    expect(session.state.gameId).toBe("g");
    expect(last("c1", "layout")).toEqual({ type: "layout", layout: "stick" });
    expect(last("c2", "layout")).toEqual({ type: "layout", layout: "stick" });
    expect(session.playing.map((p) => p.index)).toEqual([0, 1]);
  });

  test("players handed to the game carry their colours", () => {
    const { session, join, press } = setup();
    join("c1", "A");
    join("c2", "B");
    press("c1", "a");
    expect(session.playing.map((p) => p.color)).toEqual(["#22D3EE", "#FF4FA3"]);
  });

  test("overflow player gets null layout and input is not forwarded", () => {
    const { session, join, toGame, last, input } = setup();
    join("c1", "A");
    join("c2", "B");
    join("c3", "C");
    toGame();
    expect(last("c3", "layout")).toEqual({ type: "layout", layout: null });
    session.handleMessage("c3", { type: "input", data: { stick: { x: 1, y: 0 } } });
    expect(input).not.toHaveBeenCalled();
  });

  test("playing input forwarded to instance", () => {
    const { session, join, toGame, input } = setup();
    join("c1", "A");
    join("c2", "B");
    toGame();
    session.handleMessage("c2", { type: "input", data: { stick: { x: 0.5, y: 0 } } });
    expect(input).toHaveBeenCalledWith(session.room.players[1]?.id, { stick: { x: 0.5, y: 0 } });
  });

  test("quit from non-leader ignored; from leader stops and returns home, playing reset", () => {
    const { session, join, toGame, stop } = setup();
    join("c1", "A");
    join("c2", "B");
    toGame();
    session.handleMessage("c2", { type: "quit" });
    expect(session.state.screen).toBe("game");
    session.handleMessage("c1", { type: "quit" });
    expect(stop).toHaveBeenCalled();
    expect(session.state.screen).toBe("home");
    expect(session.playing).toEqual([]);
  });

  test("quit message outside a game ignored", () => {
    const { session, join } = setup();
    join("c1", "A");
    session.handleMessage("c1", { type: "quit" });
    expect(session.state.screen).toBe("home");
  });

  test("finish goes to summary with result; leader dpad; second finish / finish after quit no-op", () => {
    const { session, join, toGame, stop, last } = setup();
    join("c1", "A");
    join("c2", "B");
    toGame();
    const result = { scores: [{ playerId: "x", score: 3 }] };
    session.finish(result);
    expect(session.state.screen).toBe("summary");
    expect(session.state.result).toEqual(result);
    expect(last("c1", "layout")).toEqual({ type: "layout", layout: "dpad" });
    session.finish({ scores: [] });
    expect(session.state.result).toEqual(result);
    expect(stop).toHaveBeenCalledTimes(1);
  });

  test("summary keeps names of players who disconnected mid-game", () => {
    const { session, join, toGame } = setup();
    join("c1", "A");
    join("c2", "B");
    toGame();
    const b = session.playing[1];
    session.handleDisconnect("c2");
    session.finish({ scores: [{ playerId: b.id, score: 3 }] });
    expect(session.state.resultNames[b.id]).toBe("B");
  });

  test("names bots in the result as the game does", () => {
    const { session, join, toGame } = setup();
    join("c1", "A");
    join("c2", "B");
    toGame();
    session.finish({ scores: [{ playerId: "bot-1", name: "Bolt", score: 1 }] });
    expect(session.state.resultNames["bot-1"]).toBe("Bolt");
  });

  test("finish after quit is no-op", () => {
    const { session, join, toGame } = setup();
    join("c1", "A");
    join("c2", "B");
    toGame();
    session.quit();
    session.finish({ scores: [] });
    expect(session.state.screen).toBe("home");
    expect(session.state.result).toBeNull();
  });

  test("summary: A plays the same game again, B goes home", () => {
    const { session, join, toGame, press } = setup();
    join("c1", "A");
    join("c2", "B");
    toGame();
    session.finish({ scores: [] });
    vi.advanceTimersByTime(1000);
    press("c1", "a");
    expect(session.state.screen).toBe("game");
    expect(session.state.gameId).toBe("g");
    session.attachGame({ input: vi.fn(), stop: vi.fn() });
    session.finish({ scores: [] });
    vi.advanceTimersByTime(1000);
    press("c1", "b");
    expect(session.state.screen).toBe("home");
  });

  test("a press meant for the game does not skip the summary", () => {
    const { session, join, toGame, press } = setup();
    join("c1", "A");
    join("c2", "B");
    toGame();
    session.finish({ scores: [] });
    vi.advanceTimersByTime(900);
    press("c1", "a");
    press("c1", "b");
    expect(session.state.screen).toBe("summary");
  });

  test("play again does nothing when too few players are left", () => {
    const { session, join, toGame, press } = setup();
    join("c1", "A");
    join("c2", "B");
    toGame();
    session.handleDisconnect("c2");
    session.finish({ scores: [] });
    vi.advanceTimersByTime(1000);
    press("c1", "a");
    expect(session.state.screen).toBe("summary");
  });

  test("late input from a game's pad does nothing in the menu", () => {
    const { session, join } = setup();
    join("c1", "A");
    join("c2", "B");
    for (const down of [true, false]) {
      session.handleMessage("c1", { type: "input", data: { button: "a", down } });
    }
    expect(session.state.screen).toBe("home");
  });

  test("home focus moves and clamps", () => {
    const { session, join, press } = setup();
    join("c1", "A");
    session.menu({ dpad: "down" });
    session.menu({ dpad: "up" });
    session.menu({ dpad: "up" });
    expect(session.state.focus).toBe(0);
    press("c1", "a");
    expect(session.state.focus).toBe(0);
  });

  test("left and right move along the shelf, as up and down do", () => {
    const session = createSession({ send: () => {} }, ["a", "b", "c"].map(stubGame));
    session.menu({ dpad: "right" });
    session.menu({ dpad: "right" });
    expect(session.state.focus).toBe(2);
    session.menu({ dpad: "left" });
    expect(session.state.focus).toBe(1);
  });

  test("leader disconnect mid-game and rejoin reclaims slot and leadership", () => {
    const { session, join, toGame, last } = setup();
    join("c1", "A");
    join("c2", "B");
    toGame();
    const id = session.room.players[0]?.id;
    session.handleDisconnect("c1");
    expect(session.room.leader?.name).toBe("B");
    join("c9", "A");
    expect(last("c9", "welcome")).toEqual({ type: "welcome", playerId: id });
    expect(last("c9", "layout")).toEqual({ type: "layout", layout: "stick" });
    expect(session.room.leader?.name).toBe("A");
  });

  test("in-game join with new name gets game-running error", () => {
    const { join, toGame, last } = setup();
    join("c1", "A");
    join("c2", "B");
    toGame();
    join("c3", "C");
    expect(last("c3", "error")).toEqual({ type: "error", message: "Game in progress" });
  });

  test("room and playing are reactive", () => {
    const { session, join, toGame } = setup();
    const count = computed(() => session.room.players.length);
    const leaderName = computed(() => session.room.leader?.name);
    const playingCount = computed(() => session.playing.length);
    const canStart = computed(() => session.canStart("g"));
    expect(count.value).toBe(0);
    join("c1", "A");
    expect(count.value).toBe(1);
    expect(leaderName.value).toBe("A");
    join("c2", "B");
    expect(count.value).toBe(2);
    toGame();
    expect(playingCount.value).toBe(2);
    session.handleDisconnect("c1");
    expect(leaderName.value).toBe("B");
    session.quit();
    expect(playingCount.value).toBe(0);
    expect(canStart.value).toBe(false);
  });

  test("late attachGame after quit stops the instance and is not stored", () => {
    const { session, join, toGame, stop, input } = setup();
    join("c1", "A");
    join("c2", "B");
    toGame();
    session.quit();
    stop.mockClear();
    session.attachGame({ input, stop });
    expect(stop).toHaveBeenCalledTimes(1);
  });

  test("a second name from an already-joined connId is ignored", () => {
    const { session, join } = setup();
    join("c1", "A");
    join("c1", "Other");
    expect(session.room.players.map((p) => p.name)).toEqual(["A"]);
  });
});
