import { describe, expect, it } from "vite-plus/test";
import { formatScene, parseScene, SceneError } from "./scene.ts";
import type { SceneFile, SceneNode } from "./scene.ts";
import { resolveParams, Script } from "./script.ts";
import type { ScriptRegistry } from "./script.ts";

class Spin extends Script {
  static params = {
    speed: 1,
    label: "x",
    on: true,
    tint: "#ff0000",
    side: { choice: ["left", "right"], value: "left" },
  };
}
const scripts: ScriptRegistry = { Spin };

function sceneWith(child: Partial<SceneNode>) {
  return { version: 1, nodes: [{ name: "Root", children: [{ name: "Child", ...child }] }] };
}

function errorOf(fn: () => void): SceneError {
  try {
    fn();
  } catch (error) {
    if (error instanceof SceneError) {
      return error;
    }
    throw error;
  }
  throw new Error("expected a SceneError");
}

describe("resolveParams", () => {
  it("returns the defaults, with a choice's value", () => {
    expect(resolveParams(Spin)).toEqual({
      speed: 1,
      label: "x",
      on: true,
      tint: "#ff0000",
      side: "left",
    });
  });

  it("applies overrides", () => {
    expect(resolveParams(Spin, { speed: 3, side: "right" })).toEqual({
      speed: 3,
      label: "x",
      on: true,
      tint: "#ff0000",
      side: "right",
    });
  });
});

describe("parseScene", () => {
  it("names the node path and the script for an unknown script", () => {
    const error = errorOf(() => parseScene(sceneWith({ script: "Nope" }), scripts));
    expect(error.path).toBe("Root/Child");
    expect(error.message).toContain("Nope");
  });

  it("throws for an undeclared param", () => {
    const error = errorOf(() =>
      parseScene(sceneWith({ script: "Spin", params: { fast: 1 } }), scripts),
    );
    expect(error.path).toBe("Root/Child");
    expect(error.message).toContain("fast");
  });

  it("throws for a param of the wrong type", () => {
    const error = errorOf(() =>
      parseScene(sceneWith({ script: "Spin", params: { speed: "3" } }), scripts),
    );
    expect(error.path).toBe("Root/Child");
    expect(error.message).toContain("speed");
  });

  it("throws for a choice value not in the list", () => {
    const error = errorOf(() =>
      parseScene(sceneWith({ script: "Spin", params: { side: "up" } }), scripts),
    );
    expect(error.path).toBe("Root/Child");
    expect(error.message).toContain("side");
  });

  it("throws for an unsupported version", () => {
    expect(() => parseScene({ version: 2, nodes: [] }, scripts)).toThrow(SceneError);
  });

  it("throws for a node without a string name", () => {
    expect(() => parseScene({ version: 1, nodes: [{ name: 3 }] }, scripts)).toThrow(SceneError);
  });

  it("accepts a node with no script and no params", () => {
    const json = { version: 1, nodes: [{ name: "Group" }] };
    expect(parseScene(json, scripts)).toEqual(json);
  });

  it("accepts valid params of every type", () => {
    const json = sceneWith({
      script: "Spin",
      params: { speed: 2, label: "y", on: false, tint: "#00ff00", side: "right" },
    });
    expect(parseScene(json, scripts)).toEqual(json);
  });
});

describe("formatScene", () => {
  const scene: SceneFile = {
    version: 1,
    nodes: [
      {
        name: "Root",
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        params: {},
        children: [
          {
            children: [],
            scale: [2, 2, 2],
            rotation: [0, 90, 0],
            position: [1, 2, 3],
            params: { speed: 1, side: "right", label: "x" },
            script: "Spin",
            name: "Child",
          },
        ],
      },
    ],
  };

  it("writes stable, indented text without defaults, vectors on one line", () => {
    expect(formatScene(scene, scripts)).toBe(
      [
        "{",
        '  "version": 1,',
        '  "nodes": [',
        "    {",
        '      "name": "Root",',
        '      "children": [',
        "        {",
        '          "name": "Child",',
        '          "script": "Spin",',
        '          "params": {',
        '            "side": "right"',
        "          },",
        '          "position": [1, 2, 3],',
        '          "rotation": [0, 90, 0],',
        '          "scale": [2, 2, 2]',
        "        }",
        "      ]",
        "    }",
        "  ]",
        "}",
        "",
      ].join("\n"),
    );
  });

  it("keeps negative and fractional vector values intact", () => {
    const text = formatScene(
      { version: 1, nodes: [{ name: "P", position: [-3.76, 0, 1e-7] }] },
      scripts,
    );
    expect(text).toContain('"position": [-3.76, 0, 1e-7]');
  });

  it("orders keys and ends with a newline", () => {
    const text = formatScene(scene, scripts);
    expect(text.endsWith("}\n")).toBe(true);
    expect(text.split("\n")[1]).toBe('  "version": 1,');
    const keys = [...text.matchAll(/"(\w+)":/g)].map((match) => match[1]);
    expect(keys).toEqual([
      "version",
      "nodes",
      "name",
      "children",
      "name",
      "script",
      "params",
      "side",
      "position",
      "rotation",
      "scale",
    ]);
  });

  it("round-trips through parseScene", () => {
    expect(parseScene(JSON.parse(formatScene(scene, scripts)), scripts)).toEqual({
      version: 1,
      nodes: [
        {
          name: "Root",
          children: [
            {
              name: "Child",
              script: "Spin",
              params: { side: "right" },
              position: [1, 2, 3],
              rotation: [0, 90, 0],
              scale: [2, 2, 2],
            },
          ],
        },
      ],
    });
  });
});
