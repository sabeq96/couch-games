import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

// A stand-in for PeerJS: opens on the next microtask and lets tests fire events.
const peers: Array<FakePeer> = [];
class FakePeer {
  destroyed = false;
  reconnect = vi.fn();
  private handlers = new Map<string, Array<(...args: Array<unknown>) => void>>();
  constructor() {
    peers.push(this);
    queueMicrotask(() => this.emit("open"));
  }
  on(event: string, cb: (...args: Array<unknown>) => void): void {
    this.handlers.set(event, [...(this.handlers.get(event) ?? []), cb]);
  }
  emit(event: string, ...args: Array<unknown>): void {
    for (const cb of this.handlers.get(event) ?? []) {
      cb(...args);
    }
  }
  destroy(): void {
    this.destroyed = true;
  }
}
vi.mock("peerjs", () => ({ Peer: FakePeer }));

const { createHost } = await import("./host.ts");

describe("host reconnects to the signalling server with backoff", () => {
  beforeEach(() => {
    peers.length = 0;
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it("waits 1 s, then 2 s, then 4 s between attempts, capped at 30 s", async () => {
    await createHost();
    const peer = peers[0];
    const waits: Array<number> = [];
    for (let i = 0; i < 7; i++) {
      const before = peer.reconnect.mock.calls.length;
      peer.emit("disconnected");
      let waited = 0;
      while (peer.reconnect.mock.calls.length === before && waited < 60_000) {
        vi.advanceTimersByTime(100);
        waited += 100;
      }
      waits.push(waited);
    }
    expect(waits).toEqual([1000, 2000, 4000, 8000, 16_000, 30_000, 30_000]);
  });

  it("starts again from 1 s once the connection is back", async () => {
    await createHost();
    const peer = peers[0];
    peer.emit("disconnected");
    vi.advanceTimersByTime(1000);
    peer.emit("disconnected");
    vi.advanceTimersByTime(2000);
    peer.emit("open");
    peer.emit("disconnected");
    vi.advanceTimersByTime(999);
    expect(peer.reconnect).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(1);
    expect(peer.reconnect).toHaveBeenCalledTimes(3);
  });

  it("does not reconnect after the host is closed", async () => {
    const host = await createHost();
    const peer = peers[0];
    peer.emit("disconnected");
    host.close();
    vi.advanceTimersByTime(60_000);
    expect(peer.reconnect).not.toHaveBeenCalled();
  });
});
