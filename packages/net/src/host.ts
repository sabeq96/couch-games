import { Peer } from "peerjs";
import type { DataConnection } from "peerjs";
import { generateHostCode, peerIdForCode } from "./code.ts";
import { inputReceiver } from "./inputs.ts";
import type { Inputs } from "./inputs.ts";
import { QUICK_CHANNEL } from "./protocol.ts";
import type { HostMessage, PhoneMessage, PhonePacket } from "./protocol.ts";

export interface Host {
  code: string;
  send(connId: string, msg: HostMessage): void;
  onMessage(cb: (connId: string, msg: PhoneMessage) => void): void;
  onDisconnect(cb: (connId: string) => void): void;
  close(): void;
}

const MAX_ATTEMPTS = 5;
// Wait between reconnect attempts: 1 s, doubling, capped. The public signalling server
// rate-limits by IP, and instant retries against a refusing server keep the limit going.
const RECONNECT = { firstDelay: 1000, maxDelay: 30_000 };

function openPeer(code: string): Promise<Peer> {
  return new Promise((resolve, reject) => {
    const peer = new Peer(peerIdForCode(code));
    let opened = false;
    let delay = RECONNECT.firstDelay;
    peer.on("open", () => {
      opened = true;
      delay = RECONNECT.firstDelay; // back online: the next drop starts from the short wait
      resolve(peer);
    });
    peer.on("error", (error) => {
      // After open, errors (e.g. a dropped signalling socket) are non-fatal: keep the room alive.
      if (!opened) {
        peer.destroy();
        reject(error);
      }
    });
    // Reconnect to the signalling server so new phones can still join.
    peer.on("disconnected", () => {
      if (!opened || peer.destroyed) {
        return;
      }
      setTimeout(() => {
        if (!peer.destroyed) {
          peer.reconnect();
        }
      }, delay);
      delay = Math.min(delay * 2, RECONNECT.maxDelay);
    });
  });
}

export async function createHost(): Promise<Host> {
  let peer: Peer | undefined;
  let code = "";
  for (let attempt = 0; !peer; attempt++) {
    if (attempt === MAX_ATTEMPTS) {
      throw new Error("Could not create a room");
    }
    code = generateHostCode();
    try {
      peer = await openPeer(code);
    } catch (error) {
      if (!(error instanceof Error) || !("type" in error) || error.type !== "unavailable-id") {
        throw new Error("Can't reach the connection server", { cause: error });
      }
    }
  }
  const hostPeer = peer;

  const conns = new Map<string, DataConnection>();
  let messageCb: ((connId: string, msg: PhoneMessage) => void) | undefined;
  let disconnectCb: ((connId: string) => void) | undefined;

  hostPeer.on("connection", (conn) => {
    const connId = conn.connectionId;
    conns.set(connId, conn);
    const take = inputReceiver((data) => messageCb?.(connId, { type: "input", data }));
    conn.on("open", () => {
      const { label, options } = QUICK_CHANNEL;
      const quick = conn.peerConnection.createDataChannel(label, options);
      // Data comes from our own phone page, so it is trusted to match, here and below.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      quick.onmessage = ({ data }) => take(JSON.parse(data as string) as Inputs);
    });
    conn.on("data", (data) => {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      const packet = data as PhonePacket;
      if (packet.type === "inputs") {
        take(packet.inputs);
      } else {
        messageCb?.(connId, packet);
      }
    });
    const gone = () => {
      if (conns.delete(connId)) {
        disconnectCb?.(connId);
      }
    };
    conn.on("close", gone);
    conn.on("error", gone);
  });

  return {
    code,
    send(connId, msg) {
      void conns.get(connId)?.send(msg);
    },
    onMessage(cb) {
      messageCb = cb;
    },
    onDisconnect(cb) {
      disconnectCb = cb;
    },
    close() {
      conns.clear();
      hostPeer.destroy();
    },
  };
}
