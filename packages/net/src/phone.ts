import { Peer } from "peerjs";
import { peerIdForCode } from "./code.ts";
import type { HostMessage, PhoneMessage } from "./protocol.ts";

export interface PhoneLink {
  send(msg: PhoneMessage): void;
  onMessage(cb: (msg: HostMessage) => void): void;
  onClose(cb: () => void): void;
  close(): void;
}

export function joinHost(code: string): Promise<PhoneLink> {
  return new Promise((resolve, reject) => {
    const peer = new Peer();
    let opened = false;
    let messageCb: ((msg: HostMessage) => void) | undefined;
    let closeCb: (() => void) | undefined;

    peer.on("error", (error) => {
      if (opened) {
        closeCb?.();
        return;
      }
      peer.destroy();
      reject(new Error(error.type === "peer-unavailable" ? "Host not found" : "Connection failed"));
    });

    peer.on("open", () => {
      const conn = peer.connect(peerIdForCode(code), { reliable: true });
      conn.on("open", () => {
        opened = true;
        resolve({
          send: (msg) => {
            void conn.send(msg);
          },
          onMessage: (cb) => {
            messageCb = cb;
          },
          onClose: (cb) => {
            closeCb = cb;
          },
          close: () => peer.destroy(),
        });
      });
      // Data comes from our own launcher page, so it is trusted to match HostMessage.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      conn.on("data", (data) => messageCb?.(data as HostMessage));
      conn.on("close", () => closeCb?.());
      conn.on("error", () => {
        if (opened) {
          closeCb?.();
          return;
        }
        peer.destroy();
        reject(new Error("Connection failed"));
      });
    });
  });
}
