import { Peer } from "peerjs";
import type { DataConnection } from "peerjs";
import { generateHostCode, peerIdForCode } from "./code.ts";
import type { HostMessage, PhoneMessage } from "./protocol.ts";

export interface Host {
  code: string;
  send(connId: string, msg: HostMessage): void;
  onMessage(cb: (connId: string, msg: PhoneMessage) => void): void;
  onDisconnect(cb: (connId: string) => void): void;
  close(): void;
}

const MAX_ATTEMPTS = 5;

function openPeer(code: string): Promise<Peer> {
  return new Promise((resolve, reject) => {
    const peer = new Peer(peerIdForCode(code));
    let opened = false;
    peer.on("open", () => {
      opened = true;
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
      if (opened && !peer.destroyed) {
        peer.reconnect();
      }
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
    // Data comes from our own phone page, so it is trusted to match PhoneMessage.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    conn.on("data", (data) => messageCb?.(connId, data as PhoneMessage));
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
