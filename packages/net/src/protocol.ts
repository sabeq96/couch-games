export type PhoneMessage =
  | { type: "join"; name: string }
  | { type: "input"; data: unknown }
  | { type: "quit" };

export type HostMessage =
  | { type: "welcome"; playerId: string }
  | {
      type: "room";
      players: Array<{ id: string; name: string; connected: boolean }>;
      leaderId: string | null;
      inGame: boolean;
    }
  | { type: "layout"; layout: string | null } // null = waiting screen
  | { type: "error"; message: string };
