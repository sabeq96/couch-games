import { PLAYER_COLORS } from "@couch/games";

export interface RoomPlayer {
  id: string;
  name: string;
  connId: string | null; // null = disconnected (only kept during a game)
  slot: number | null; // index into PLAYER_COLORS; null = grey (all colours taken)
}

export type JoinResult =
  | { ok: true; player: RoomPlayer }
  | { ok: false; error: "name-taken" | "game-running" };

const key = (name: string) => name.trim().toLowerCase();
const same = (a: string, b: string) => key(a) === key(b);

export class Room {
  players: Array<RoomPlayer> = [];
  inGame = false;
  private lastSlot = new Map<string, number>(); // name key -> slot, so a returning name gets its colour back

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
    const player: RoomPlayer = { id: crypto.randomUUID(), name: name.trim(), connId, slot: null };
    const previous = this.lastSlot.get(key(name));
    this.giveSlot(player, previous !== undefined && this.isFree(previous) ? previous : this.freeSlot());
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
      this.fillFreeSlots();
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
    this.fillFreeSlots();
  }

  private isFree(slot: number): boolean {
    return !this.players.some((p) => p.slot === slot);
  }

  private freeSlot(): number | null {
    for (let slot = 0; slot < PLAYER_COLORS.length; slot++) {
      if (this.isFree(slot)) {
        return slot;
      }
    }
    return null;
  }

  private giveSlot(player: RoomPlayer, slot: number | null): void {
    player.slot = slot;
    if (slot !== null) {
      this.lastSlot.set(key(player.name), slot);
    }
  }

  // Grey players take freed colours in join order.
  private fillFreeSlots(): void {
    for (const player of this.players) {
      if (player.slot === null) {
        this.giveSlot(player, this.freeSlot());
      }
    }
  }
}
