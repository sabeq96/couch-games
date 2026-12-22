import type { BufferGeometry } from "three";
import { STLLoader } from "three/addons/loaders/STLLoader.js";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";

// Models the games load from files: a folder per asset in `assets/`, with an STL file per part
// and `colors.json`. The files are in mm, up is z, the front toward -y.

/** m per mm of a model. */
export const SCALE = 0.01;
const CREASE = 0.7; // rad; softer edges than this are drawn round

/** Reads a part: in metres, up is y, and its front (-y in the file) faces +z. */
export function toGeometry(data: ArrayBuffer): BufferGeometry {
  const geometry = toCreasedNormals(new STLLoader().parse(data), CREASE);
  return geometry.rotateX(-Math.PI / 2).scale(SCALE, SCALE, SCALE);
}

export interface Part {
  /** As in the file; do not change or dispose it, clone it. */
  geometry: BufferGeometry;
  color: string;
}
export type Parts = Map<string, Part>;
export type Read = (url: URL) => Promise<ArrayBuffer>;

/** Where the file of a part is. */
export const partUrl = (asset: string, part: string): URL =>
  new URL(`./assets/${asset}/${part}.stl`, import.meta.url);

const download: Read = async (url) => {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url} answered ${response.status}`);
  }
  return response.arrayBuffer();
};

/**
 * The models of a game: `colors` is each asset it uses, with its parts and their colours. They
 * are all loaded at once, before the game draws anything, so drawing needs no waiting.
 */
export function modelSet<Asset extends string>(colors: Record<Asset, Record<string, string>>) {
  const loaded = new Map<Asset, Parts>();
  let loading: Promise<void> | null = null;

  const loadAsset = async (asset: Asset, read: Read) => {
    const parts = await Promise.all(
      Object.entries(colors[asset]).map(async ([part, color]) => {
        const geometry = toGeometry(await read(partUrl(asset, part)));
        return [part, { geometry, color }] as const;
      }),
    );
    loaded.set(asset, new Map(parts));
  };

  return {
    colors,
    /** Loads every model, once. `read` gets a file's bytes; a test passes its own. */
    load(read: Read = download): Promise<void> {
      const assets = Object.keys(colors).filter((key): key is Asset => key in colors);
      loading ??= Promise.all(assets.map((asset) => loadAsset(asset, read))).then(
        () => undefined,
        (error: unknown) => {
          loading = null; // the next match tries again
          throw error;
        },
      );
      return loading;
    },
    /** The parts of a loaded model by name. */
    get(asset: Asset): Parts {
      const parts = loaded.get(asset);
      if (!parts) {
        throw new Error(`Model ${asset} is not loaded`);
      }
      return parts;
    },
  };
}

/**
 * Starts something once `load` is done, and returns at once a stand-in for it: calls made before
 * that, and after `stop`, do nothing or give `idle`.
 */
export function whenLoaded<T>(load: Promise<void>, start: () => T) {
  let made: T | null = null;
  let stopped = false;
  load
    .then(() => {
      if (!stopped) {
        made = start();
      }
    })
    .catch(console.error);
  return {
    get made(): T | null {
      return made;
    },
    /** Takes it down with `end`, or keeps it from ever starting. */
    stop(end: (made: T) => void): void {
      stopped = true;
      if (made) {
        end(made);
        made = null;
      }
    },
  };
}
