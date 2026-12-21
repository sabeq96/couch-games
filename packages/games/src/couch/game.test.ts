import { describe, expect, it, vi } from "vite-plus/test";
import type { Mounted, MountOptions } from "@couch/engine";
import { Couch, couch, defineCouchGame } from "./game.ts";
import type { CouchGameOptions } from "./game.ts";
import type { GameResult, Player } from "./contract.ts";
import scene from "../pong/scene.json";
import { scripts } from "../pong/scripts/index.ts";
import { systems } from "../pong/systems/index.ts";

const p1: Player = { id: "p1", name: "One", index: 0, color: "#f00" };
const p2: Player = { id: "p2", name: "Two", index: 1, color: "#00f" };

// The mount stand-in never touches the container.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const fakeContainer = {} as HTMLElement;

const options: CouchGameOptions = {
  id: "t",
  name: "T",
  minPlayers: 1,
  maxPlayers: 2,
  controller: "tilt",
  scene,
  scripts,
  systems,
  maxDt: 1 / 30,
  owner: (_p, i) => (i ? "right" : "left"),
};

describe("Couch", () => {
  it("forwards only the first end", () => {
    const end = vi.fn<(result: GameResult) => void>();
    const service = new Couch([p1], end);
    service.end({ scores: [] });
    service.end({ scores: [{ playerId: "p1", score: 1 }] });
    expect(end).toHaveBeenCalledTimes(1);
    expect(end).toHaveBeenCalledWith({ scores: [] });
    expect(service.players).toEqual([p1]);
  });
  it("is looked up from a world by couch()", () => {
    const service = new Couch([p1], () => {});
    const world = { service: (cls: unknown) => (cls === Couch ? service : undefined) };
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    expect(couch(world as never)).toBe(service);
  });
});

describe("defineCouchGame", () => {
  it("throws for a scene that is not JSON", () => {
    expect(() => defineCouchGame({ ...options, scene: 5 })).toThrow();
  });
  it("mounts with phone bindings and the Couch service, and routes input to the phone source", () => {
    let captured: MountOptions | undefined;
    const send = vi.fn<Mounted["send"]>();
    const stop = vi.fn();
    const fake = (_container: HTMLElement, opts: MountOptions): Mounted => {
      captured = opts;
      return { send, stop };
    };
    const game = defineCouchGame(options, fake);
    const end = vi.fn();
    const instance = game.create({
      container: fakeContainer,
      players: [p1, p2],
      end,
    });
    expect(captured?.input?.bindings.map((b) => [b.source, b.owner])).toEqual([
      ["phone:p1", "left"],
      ["phone:p2", "right"],
    ]);
    expect(captured?.services?.some((s) => s.constructor === Couch)).toBe(true);
    instance.input("p1", { tilt: 0.5 });
    expect(send).toHaveBeenCalledWith("phone:p1", { tilt: 0.5 });
    instance.stop();
    expect(stop).toHaveBeenCalled();
  });
  it("defaults the owner to the player id", () => {
    let captured: MountOptions | undefined;
    const game = defineCouchGame({ ...options, owner: undefined }, (_c, opts) => {
      captured = opts;
      return { send() {}, stop() {} };
    });
    game.create({ container: fakeContainer, players: [p1], end() {} });
    expect(captured?.input?.bindings[0]?.owner).toBe("p1");
  });
});
