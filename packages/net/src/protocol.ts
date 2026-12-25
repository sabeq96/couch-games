import type { Inputs } from "./inputs.ts";

export type PhoneMessage =
  | { type: "join"; name: string }
  | { type: "input"; data: unknown }
  | { type: "quit" };

/** What a phone really sends: its inputs travel in packets, see `inputs.ts`. */
export type PhonePacket =
  | Exclude<PhoneMessage, { type: "input" }>
  | { type: "inputs"; inputs: Inputs };

/**
 * The channel for inputs that never waits for a lost packet. Both ends open it under this id, so
 * nothing has to be agreed first.
 */
export const QUICK_CHANNEL = {
  label: "quick",
  options: { negotiated: true, id: 100, ordered: false, maxRetransmits: 0 },
} as const;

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
