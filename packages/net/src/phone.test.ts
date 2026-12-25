import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";

/** Events of a stand-in for PeerJS, fired by the tests. */
class Emitter {
  private handlers = new Map<string, Array<() => void>>();
  on(event: string, cb: () => void): void {
    this.handlers.set(event, [...(this.handlers.get(event) ?? []), cb]);
  }
  emit(event: string): void {
    for (const cb of this.handlers.get(event) ?? []) {
      cb();
    }
  }
}
class FakeConn extends Emitter {
  send = vi.fn();
  peerConnection = { createDataChannel: () => ({ readyState: "connecting" }) };
}
let peer: FakePeer;
class FakePeer extends Emitter {
  conn = new FakeConn();
  destroy = vi.fn();
  connect = () => this.conn;
  constructor() {
    super();
    peer = this;
  }
}
vi.mock("peerjs", () => ({ Peer: FakePeer }));

const { joinHost } = await import("./phone.ts");

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it("gives up joining on a network that hangs", async () => {
  const refused = expect(joinHost("ABCD")).rejects.toThrow("Connection failed");
  await vi.advanceTimersByTimeAsync(10_000);
  await refused;
  expect(peer.destroy).toHaveBeenCalledOnce();
});

it("keeps a connection that opened", async () => {
  const joining = joinHost("ABCD");
  peer.emit("open");
  peer.conn.emit("open");
  await joining;
  await vi.advanceTimersByTimeAsync(60_000);
  expect(peer.destroy).not.toHaveBeenCalled();
});
