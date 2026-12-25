import { Peer } from "peerjs";
import { peerIdForCode } from "./code.ts";
import { inputSender } from "./inputs.ts";
import { QUICK_CHANNEL } from "./protocol.ts";
import type { HostMessage, PhoneMessage, PhonePacket } from "./protocol.ts";

export interface PhoneLink {
  send(msg: Exclude<PhoneMessage, { type: "input" }>): void;
  /** Sends an input. One with a `latest` replaces the one before it of that name, so it may be skipped. */
  input(data: unknown, latest?: string): void;
  onMessage(cb: (msg: HostMessage) => void): void;
  onClose(cb: () => void): void;
  close(): void;
}

/** ms until joining is given up: on a network that hangs PeerJS never says so. */
const JOIN_TIMEOUT = 10_000;

export function joinHost(code: string): Promise<PhoneLink> {
  return new Promise((resolve, reject) => {
    const peer = new Peer();
    let opened = false;
    let messageCb: ((msg: HostMessage) => void) | undefined;
    let closeCb: (() => void) | undefined;
    let closed = false;
    const signalClose = () => {
      if (!closed) {
        closed = true;
        closeCb?.();
      }
    };

    const timeout = setTimeout(() => {
      peer.destroy();
      reject(new Error("Connection failed"));
    }, JOIN_TIMEOUT);

    peer.on("error", (error) => {
      // After open only the data connection matters; peer-level errors can be non-fatal.
      if (opened) {
        return;
      }
      peer.destroy();
      reject(new Error(error.type === "peer-unavailable" ? "Host not found" : "Connection failed"));
    });

    peer.on("open", () => {
      const conn = peer.connect(peerIdForCode(code), { reliable: true });
      conn.on("open", () => {
        opened = true;
        clearTimeout(timeout);
        const { label, options } = QUICK_CHANNEL;
        const quick = conn.peerConnection.createDataChannel(label, options);
        const send = (packet: PhonePacket) => void conn.send(packet);
        resolve({
          send,
          input: inputSender(
            (inputs) => {
              if (quick.readyState === "open") {
                quick.send(JSON.stringify(inputs));
              } else {
                send({ type: "inputs", inputs });
              }
            },
            (inputs) => send({ type: "inputs", inputs }),
          ),
          onMessage: (cb) => {
            messageCb = cb;
          },
          onClose: (cb) => {
            closeCb = cb;
          },
          close: () => {
            closed = true;
            peer.destroy();
          },
        });
      });
      // Data comes from our own launcher page, so it is trusted to match HostMessage.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      conn.on("data", (data) => messageCb?.(data as HostMessage));
      const failed = () => {
        if (opened) {
          signalClose();
          return;
        }
        peer.destroy();
        reject(new Error("Connection failed"));
      };
      conn.on("close", failed);
      conn.on("error", failed);
    });
  });
}
