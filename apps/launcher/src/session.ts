import { reactive } from "vue";
import type { DpadInput, GameDefinition, GameInstance, GameResult, Player } from "@couch/games";
import { playerColor } from "@couch/games";
import type { Host, PhoneMessage } from "@couch/net";
import { Room } from "./room.ts";

export type Screen = "home" | "game" | "summary";
export type HostLike = Pick<Host, "send">;

export interface Session {
  state: {
    screen: Screen;
    focus: number; // index of the highlighted game on Home
    gameId: string | null; // game being played, or last played
    result: GameResult | null;
    resultNames: Record<string, string>; // captured at finish: players may disconnect afterwards
    toast: string | null;
  };
  room: Room;
  playing: Array<Player>;
  handleMessage(connId: string, msg: PhoneMessage): void;
  handleDisconnect(connId: string): void;
  menu(input: DpadInput): void;
  start(gameId: string): void;
  attachGame(instance: GameInstance): void;
  finish(result: GameResult): void;
  quit(): void;
  playAgain(): void;
  backToGames(): void;
  canStart(gameId: string): boolean;
}

const SUMMARY_DEAF = 1000; // ms: a press meant for the game must not skip the Summary

const DPADS = new Set(["up", "down", "left", "right"]);
const BUTTONS = new Set(["a", "b"]);

function isDpadInput(data: unknown): data is DpadInput {
  if (typeof data !== "object" || data === null) {
    return false;
  }
  // Only a game's pad says `down`; its last input can arrive after the game.
  if ("down" in data) {
    return false;
  }
  if ("dpad" in data) {
    return typeof data.dpad === "string" && DPADS.has(data.dpad);
  }
  return "button" in data && typeof data.button === "string" && BUTTONS.has(data.button);
}

export function createSession(host: HostLike, games: Array<GameDefinition>): Session {
  const state: Session["state"] = reactive({
    screen: "home",
    focus: 0,
    gameId: null,
    result: null,
    resultNames: {},
    toast: null,
  });
  const room = reactive(new Room());
  const playing: Array<Player> = reactive([]);
  let instance: GameInstance | null = null;
  let finishedAt = -Infinity;

  const currentGame = () => games.find((g) => g.id === state.gameId);

  function go(screen: Screen) {
    state.screen = screen;
  }

  function broadcast() {
    const leader = room.leader;
    const game = currentGame();
    const roomMsg = {
      type: "room" as const,
      players: room.players.map((p) => ({ id: p.id, name: p.name, connected: p.connId !== null })),
      leaderId: leader?.id ?? null,
      inGame: room.inGame,
    };
    for (const p of room.players) {
      if (p.connId === null) {
        continue;
      }
      let layout: string | null;
      if (state.screen === "game") {
        layout = session.playing.some((q) => q.id === p.id) ? (game?.controller ?? null) : null;
      } else {
        layout = p === leader ? "dpad" : null;
      }
      host.send(p.connId, roomMsg);
      host.send(p.connId, { type: "layout", layout });
    }
  }

  function endGame() {
    instance?.stop();
    instance = null;
    playing.length = 0;
    room.endGame();
  }

  const session: Session = {
    state,
    room,
    playing,

    handleMessage(connId, msg) {
      if (msg.type === "join") {
        const known = room.byConn(connId);
        if (known) {
          // A phone that woke up asks whether it is still in.
          host.send(connId, { type: "welcome", playerId: known.id });
          return;
        }
        const res = room.join(connId, msg.name);
        if (!res.ok) {
          host.send(connId, { type: "error", message: "Game in progress" });
          return;
        }
        if (res.replaced !== null) {
          host.send(res.replaced, { type: "error", message: "Your name joined on another phone" });
        }
        host.send(connId, { type: "welcome", playerId: res.player.id });
        broadcast();
        return;
      }
      const player = room.byConn(connId);
      if (!player) {
        return;
      }
      if (msg.type === "input") {
        if (state.screen === "game") {
          if (session.playing.some((p) => p.id === player.id)) {
            instance?.input(player.id, msg.data);
          }
        } else if (player === room.leader && isDpadInput(msg.data)) {
          if (state.screen !== "summary" || Date.now() - finishedAt >= SUMMARY_DEAF) {
            session.menu(msg.data);
          }
        }
      } else if (state.screen === "game" && player === room.leader) {
        session.quit();
      }
    },

    handleDisconnect(connId) {
      if (!room.byConn(connId)) {
        return;
      }
      room.disconnect(connId);
      broadcast();
    },

    menu(input) {
      const pressed = "button" in input ? input.button : input.dpad;
      if (state.screen === "home") {
        if (pressed !== "a" && pressed !== "b") {
          const next = state.focus + (pressed === "right" || pressed === "down" ? 1 : -1);
          state.focus = Math.max(0, Math.min(games.length - 1, next));
        } else if (pressed === "a") {
          const game = games[state.focus];
          if (game) {
            session.start(game.id);
          }
        }
      } else if (state.screen === "summary") {
        if (pressed === "a") {
          session.playAgain();
        } else if (pressed === "b") {
          session.backToGames();
        }
      }
    },

    start(gameId) {
      const game = games.find((g) => g.id === gameId);
      if (!game || !session.canStart(gameId)) {
        return;
      }
      state.gameId = gameId;
      state.focus = games.indexOf(game);
      playing.splice(
        0,
        playing.length,
        ...room.players
          .filter((p) => p.connId !== null)
          .slice(0, game.maxPlayers)
          .map((p, index) => ({ id: p.id, name: p.name, index, color: playerColor(p.slot) })),
      );
      room.startGame();
      state.result = null;
      go("game");
      broadcast();
    },

    attachGame(created) {
      if (state.screen !== "game") {
        created.stop();
        return;
      }
      instance = created;
    },

    finish(result) {
      if (state.screen !== "game") {
        return;
      }
      state.resultNames = Object.fromEntries(playing.map((p) => [p.id, p.name]));
      for (const { playerId, name } of result.scores) {
        if (name !== undefined) {
          state.resultNames[playerId] = name;
        }
      }
      endGame();
      state.result = result;
      finishedAt = Date.now();
      go("summary");
      broadcast();
    },

    quit() {
      if (state.screen !== "game") {
        return;
      }
      endGame();
      go("home");
      broadcast();
    },

    playAgain() {
      if (state.gameId) {
        session.start(state.gameId);
      }
    },

    backToGames() {
      go("home");
      broadcast();
    },

    canStart(gameId) {
      const game = games.find((g) => g.id === gameId);
      if (state.screen === "game" || !game) {
        return false;
      }
      return room.players.filter((p) => p.connId !== null).length >= game.minPlayers;
    },
  };
  return session;
}
