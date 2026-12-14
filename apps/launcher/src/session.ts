import { reactive } from "vue";
import type { DpadInput, GameDefinition, GameInstance, GameResult, Player } from "@couch/games";
import type { Host, PhoneMessage } from "@couch/net";
import { Room } from "./room.ts";

export type Screen = "home" | "lobby" | "game" | "summary";
export type HostLike = Pick<Host, "send">;

export interface Session {
  state: {
    screen: Screen;
    focus: number;
    gameId: string | null;
    result: GameResult | null;
    resultNames: Record<string, string>; // captured at finish: players may disconnect afterwards
    toast: string | null;
  };
  room: Room;
  playing: Array<Player>;
  handleMessage(connId: string, msg: PhoneMessage): void;
  handleDisconnect(connId: string): void;
  menu(input: DpadInput): void;
  selectGame(id: string): void;
  start(): void;
  attachGame(instance: GameInstance): void;
  finish(result: GameResult): void;
  quit(): void;
  playAgain(): void;
  backToGames(): void;
  canStart(): boolean;
}

const DPADS = new Set(["up", "down", "left", "right"]);
const BUTTONS = new Set(["a", "b"]);

function isDpadInput(data: unknown): data is DpadInput {
  if (typeof data !== "object" || data === null) {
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

  const currentGame = () => games.find((g) => g.id === state.gameId);

  function go(screen: Screen) {
    state.screen = screen;
    state.focus = 0;
  }

  function broadcast() {
    const leader = room.leader;
    const game = currentGame();
    const lobby = {
      type: "lobby" as const,
      players: room.players.map((p) => ({ id: p.id, name: p.name, connected: p.connId !== null })),
      leaderId: leader?.id ?? null,
      gameId: state.gameId,
      inGame: room.inGame,
      canStart: session.canStart(),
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
      host.send(p.connId, lobby);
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
        if (room.byConn(connId)) {
          return;
        }
        const res = room.join(connId, msg.name);
        if (!res.ok) {
          const message = res.error === "name-taken" ? "Name already taken" : "Game in progress";
          host.send(connId, { type: "error", message });
          return;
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
          session.menu(msg.data);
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
        if (pressed === "up" || pressed === "down") {
          const next = state.focus + (pressed === "down" ? 1 : -1);
          state.focus = Math.max(0, Math.min(games.length - 1, next));
        } else if (pressed === "a") {
          const game = games[state.focus];
          if (game) {
            session.selectGame(game.id);
          }
        }
      } else if (state.screen === "lobby") {
        if (pressed === "a") {
          session.start();
        } else if (pressed === "b") {
          session.backToGames();
        }
      } else if (state.screen === "summary") {
        if (pressed === "left" || pressed === "right") {
          state.focus = pressed === "left" ? 0 : 1;
        } else if (pressed === "a") {
          if (state.focus === 0) {
            session.playAgain();
          } else {
            session.backToGames();
          }
        }
      }
    },

    selectGame(id) {
      state.gameId = id;
      go("lobby");
      broadcast();
    },

    start() {
      const game = currentGame();
      if (!game || !session.canStart()) {
        return;
      }
      playing.splice(
        0,
        playing.length,
        ...room.players
          .filter((p) => p.connId !== null)
          .slice(0, game.maxPlayers)
          .map((p, index) => ({ id: p.id, name: p.name, index })),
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
      endGame();
      state.result = result;
      go("summary");
      broadcast();
    },

    quit() {
      if (state.screen !== "game") {
        return;
      }
      endGame();
      go("lobby");
      broadcast();
    },

    playAgain() {
      go("lobby");
      broadcast();
    },

    backToGames() {
      state.gameId = null;
      go("home");
      broadcast();
    },

    canStart() {
      const game = currentGame();
      if (state.screen !== "lobby" || !game) {
        return false;
      }
      return room.players.filter((p) => p.connId !== null).length >= game.minPlayers;
    },
  };
  return session;
}
