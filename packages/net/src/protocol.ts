export interface LobbyPlayer {
  id: string;
  name: string;
  connected: boolean;
}

export type PhoneMessage =
  | { type: "join"; name: string }
  | { type: "input"; data: unknown }
  | { type: "quit" };

export type HostMessage =
  | { type: "welcome"; playerId: string }
  | {
      type: "lobby";
      players: Array<LobbyPlayer>;
      leaderId: string | null;
      gameId: string | null;
      inGame: boolean;
      canStart: boolean;
    }
  | { type: "layout"; layout: string | null } // null = waiting screen
  | { type: "error"; message: string };
