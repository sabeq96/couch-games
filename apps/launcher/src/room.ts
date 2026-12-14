export interface RoomPlayer {
  id: string;
  name: string;
  connId: string | null; // null = disconnected (only kept during a game)
}

export type JoinResult =
  | { ok: true; player: RoomPlayer }
  | { ok: false; error: "name-taken" | "game-running" };

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export class Room {
  players: Array<RoomPlayer> = [];
  inGame = false;

  join(connId: string, name: string): JoinResult {
    const existing = this.players.find((p) => same(p.name, name));
    if (existing) {
      if (existing.connId !== null) {
        return { ok: false, error: "name-taken" };
      }
      existing.connId = connId;
      return { ok: true, player: existing };
    }
    if (this.inGame) {
      return { ok: false, error: "game-running" };
    }
    const player = { id: crypto.randomUUID(), name: name.trim(), connId };
    this.players.push(player);
    return { ok: true, player };
  }

  disconnect(connId: string): void {
    if (this.inGame) {
      const player = this.byConn(connId);
      if (player) {
        player.connId = null;
      }
    } else {
      this.players = this.players.filter((p) => p.connId !== connId);
    }
  }

  byConn(connId: string): RoomPlayer | undefined {
    return this.players.find((p) => p.connId === connId);
  }

  get leader(): RoomPlayer | null {
    return this.players.find((p) => p.connId !== null) ?? null;
  }

  startGame(): void {
    this.inGame = true;
  }

  endGame(): void {
    this.inGame = false;
    this.players = this.players.filter((p) => p.connId !== null);
  }
}
