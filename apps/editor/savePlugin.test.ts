import { createServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { savePlugin } from "./savePlugin.ts";

type Handler = (req: IncomingMessage, res: ServerResponse) => void;

let server: Server | undefined;
afterEach(() => server?.close());

/** Serves the plugin's save middleware on a free port and returns its base URL. */
async function serve(): Promise<string> {
  let handler: Handler | undefined;
  const plugin = savePlugin();
  // The hook only registers its middleware on the dev server it is given.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  (plugin.configureServer as (s: unknown) => void)({
    middlewares: { use: (_path: string, fn: Handler) => (handler = fn) },
  });
  server = createServer((req, res) => handler?.(req, res));
  const started = server;
  await new Promise<void>((done) => {
    started.listen(0, "127.0.0.1", done);
  });
  const address = started.address();
  if (address === null || typeof address === "string") {
    throw new Error("no port");
  }
  return `http://127.0.0.1:${address.port}`;
}

const body = JSON.stringify({ game: "pong", text: "{}" });

describe("save endpoint", () => {
  it("rejects a request from another origin with 403", async () => {
    const url = await serve();
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://evil.example" },
      body,
    });
    expect(res.status).toBe(403);
  });

  it("rejects a body that is not declared as JSON with 415", async () => {
    const url = await serve();
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "text/plain", origin: url },
      body,
    });
    expect(res.status).toBe(415);
  });
});
