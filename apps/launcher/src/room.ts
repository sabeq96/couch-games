import { PLAYER_COLORS } from "@couch/games";

export interface RoomPlayer {
  id: string;
  name: string;
  connId: string | null; // null = disconnected (only kept during a game)
  slot: number | null; // index into PLAYER_COLORS; null = grey (all colours taken)
}

export type JoinResult =
  | { ok: true; player: RoomPlayer; replaced: string | null } // the connection that had the player
  | { ok: false; error: "game-running" };

const key = (name: string) => name.trim().toLowerCase();
const same = (a: string, b: string) => key(a) === key(b);

export class Room {
  players: Array<RoomPlayer> = [];
  inGame = false;
  // name key -> slot, so a returning name gets its colour back. Not private: the session wraps
  // Room in reactive(), whose type drops private members.
  lastSlot = new Map<string, number>();

  /** A name that is in gets its player, also from a phone that still seems connected: it may be asleep. */
  join(connId: string, name: string): JoinResult {
    const existing = this.players.find((p) => same(p.name, name));
    if (existing) {
      const replaced = existing.connId;
      existing.connId = connId;
      return { ok: true, player: existing, replaced };
    }
    if (this.inGame) {
      return { ok: false, error: "game-running" };
    }
    const player: RoomPlayer = { id: crypto.randomUUID(), name: name.trim(), connId, slot: null };
    const previous = this.lastSlot.get(key(name));
    giveSlot(
      this,
      player,
      previous !== undefined && isFree(this.players, previous) ? previous : freeSlot(this.players),
    );
    this.players.push(player);
    return { ok: true, player, replaced: null };
  }

  disconnect(connId: string): void {
    if (this.inGame) {
      const player = this.byConn(connId);
      if (player) {
        player.connId = null;
      }
    } else {
      this.players = this.players.filter((p) => p.connId !== connId);
      fillFreeSlots(this);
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
    fillFreeSlots(this);
  }
}

function isFree(players: Array<RoomPlayer>, slot: number): boolean {
  return !players.some((p) => p.slot === slot);
}

function freeSlot(players: Array<RoomPlayer>): number | null {
  for (let slot = 0; slot < PLAYER_COLORS.length; slot++) {
    if (isFree(players, slot)) {
      return slot;
    }
  }
  return null;
}

function giveSlot(room: Room, player: RoomPlayer, slot: number | null): void {
  player.slot = slot;
  if (slot !== null) {
    room.lastSlot.set(key(player.name), slot);
  }
}

// Grey players take freed colours in join order.
function fillFreeSlots(room: Room): void {
  for (const player of room.players) {
    if (player.slot === null) {
      giveSlot(room, player, freeSlot(room.players));
    }
  }
}
