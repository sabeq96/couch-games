import { stat, writeFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { resolve } from "node:path";
import { text as readText } from "node:stream/consumers";
import type { Plugin } from "vite-plus";

const GAME_ID = /^[a-z0-9-]+$/;

interface SaveRequest {
  game: string;
  text: string;
}

/** The `{ game, text }` body, or `undefined` when it isn't one with a valid id and JSON text. */
function readRequest(raw: string): SaveRequest | undefined {
  try {
    const body: unknown = JSON.parse(raw);
    if (
      typeof body === "object" &&
      body !== null &&
      "game" in body &&
      typeof body.game === "string" &&
      GAME_ID.test(body.game) &&
      "text" in body &&
      typeof body.text === "string"
    ) {
      JSON.parse(body.text);
      return { game: body.game, text: body.text };
    }
  } catch {
    // not JSON: fall through to undefined
  }
  return undefined;
}

async function isDirectory(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
}

/** Handles one save request; `gamesDir` is packages/games/src. */
async function save(gamesDir: string, req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== "POST") {
    res.statusCode = 405;
    res.end();
    return;
  }
  // A page on another origin must not be able to write files through the developer's browser.
  if (req.headers.origin !== `http://${req.headers.host}`) {
    res.statusCode = 403;
    res.end("cross-origin request");
    return;
  }
  if (!req.headers["content-type"]?.startsWith("application/json")) {
    res.statusCode = 415;
    res.end("expected application/json");
    return;
  }
  const request = readRequest(await readText(req));
  if (request === undefined || !(await isDirectory(resolve(gamesDir, request.game)))) {
    res.statusCode = 400;
    res.end("expected { game, text } naming a game folder and holding JSON text");
    return;
  }
  await writeFile(resolve(gamesDir, request.game, "scene.json"), request.text);
  res.statusCode = 204;
  res.end();
}

/**
 * Dev server only: `POST /__editor/save` with `{ game, text }` writes `text` to
 * packages/games/src/<game>/scene.json. 403 for another origin, 415 for a body that isn't JSON, 400 on a bad body, 204 when written.
 */
export function savePlugin(): Plugin {
  // This file is apps/editor/savePlugin.ts, whatever directory the dev server runs from.
  const gamesDir = resolve(import.meta.dirname, "../../packages/games/src");
  return {
    name: "couch-editor-save",
    apply: "serve",
    // The editor already holds what it just saved: reloading the scene module would reset its state.
    handleHotUpdate({ file }) {
      if (file.startsWith(gamesDir) && file.endsWith("scene.json")) {
        return [];
      }
    },
    configureServer(server) {
      server.middlewares.use("/__editor/save", (req, res) => {
        save(gamesDir, req, res).catch((error: unknown) => {
          res.statusCode = 500;
          res.end(String(error));
        });
      });
    },
  };
}
