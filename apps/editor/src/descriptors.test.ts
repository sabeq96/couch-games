import { describe, expect, it } from "vite-plus/test";
import { Script, writeScene } from "@couch/engine";
import {
  AmbientLight,
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  SpotLight,
} from "three";
import {
  ADD_ITEMS,
  fieldsFor,
  paramFields,
  readField,
  sharedCount,
  targetOf,
  writeField,
} from "./descriptors.ts";

const keys = (obj: Parameters<typeof fieldsFor>[0], group: string) =>
  fieldsFor(obj)
    .find((g) => g.group === group)
    ?.fields.map((f) => f.key);

describe("fieldsFor", () => {
  it("gives a Mesh with BoxGeometry the Object, Geometry and Material groups", () => {
    const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
    expect(fieldsFor(mesh).map((g) => g.group)).toEqual(["Object", "Geometry", "Material"]);
    expect(keys(mesh, "Geometry")?.slice(0, 3)).toEqual(["width", "height", "depth"]);
    expect(keys(mesh, "Material")).toContain("roughness");
    expect(keys(mesh, "Object")).toEqual([
      "name",
      "visible",
      "position",
      "rotation",
      "scale",
      "castShadow",
      "receiveShadow",
    ]);
  });

  it("gives a SpotLight the Light group with angle and penumbra", () => {
    const keysOfLight = keys(new SpotLight(), "Light");
    expect(keysOfLight).toEqual(
      expect.arrayContaining(["color", "intensity", "distance", "decay", "angle", "penumbra"]),
    );
    expect(keys(new AmbientLight(), "Light")).toEqual(["color", "intensity"]);
  });

  it("gives a PerspectiveCamera fov near far", () => {
    expect(keys(new PerspectiveCamera(), "Camera")).toEqual(["fov", "near", "far"]);
  });

  it("gives a Group the Object group only", () => {
    expect(fieldsFor(new Group()).map((g) => g.group)).toEqual(["Object"]);
  });
});

describe("writeField", () => {
  it("changing box width rebuilds the geometry and keeps its uuid", () => {
    const mesh = new Mesh(new BoxGeometry(1, 2, 3), new MeshStandardMaterial());
    const { uuid } = mesh.geometry;
    const old = mesh.geometry;
    writeField(mesh, "geometry", { key: "width", label: "width", kind: "number" }, 5);
    expect(mesh.geometry).not.toBe(old);
    expect(mesh.geometry.uuid).toBe(uuid);
    expect(mesh.geometry.parameters).toMatchObject({ width: 5, height: 2, depth: 3 });
    expect(mesh.geometry.getAttribute("position").getX(0)).toBe(2.5);
  });

  it("changes a shared geometry for every mesh that uses it, and saves it once", () => {
    const geometry = new BoxGeometry(1, 1, 1);
    const root = new Scene();
    const a = new Mesh(geometry, new MeshStandardMaterial());
    const b = new Mesh(geometry, new MeshStandardMaterial());
    root.add(a, b);
    writeField(b, "geometry", { key: "width", label: "width", kind: "number" }, 5);
    expect(a.geometry).toBe(b.geometry);
    expect(a.geometry.uuid).toBe(geometry.uuid);
    const json = writeScene(root);
    expect(json.geometries).toEqual([expect.objectContaining({ uuid: geometry.uuid, width: 5 })]);
  });

  it("reads a geometry field from its parameters", () => {
    const mesh = new Mesh(new BoxGeometry(1, 2, 3), new MeshStandardMaterial());
    expect(readField(mesh, "geometry", { key: "height", label: "height", kind: "number" })).toBe(2);
  });

  it("edits a shared material in place for every user", () => {
    const material = new MeshStandardMaterial({ color: "#ff0000" });
    const a = new Mesh(new BoxGeometry(), material);
    const b = new Mesh(new BoxGeometry(), material);
    writeField(a, "material", { key: "color", label: "color", kind: "color" }, "#00ff00");
    expect(b.material.color.getHexString()).toBe("00ff00");
  });

  it("writes vectors, degrees and flags on the object", () => {
    const mesh = new Mesh();
    writeField(mesh, "object", { key: "position", label: "p", kind: "vec3" }, [1, 2, 3]);
    writeField(mesh, "object", { key: "rotation", label: "r", kind: "degrees" }, [0, 90, 0]);
    writeField(mesh, "object", { key: "visible", label: "v", kind: "boolean" }, false);
    expect(mesh.position.toArray()).toEqual([1, 2, 3]);
    expect(mesh.rotation.y).toBeCloseTo(Math.PI / 2);
    expect(mesh.visible).toBe(false);
  });

  it("reads back what it wrote", () => {
    const light = new SpotLight();
    const angle = { key: "angle", label: "angle", kind: "degrees" } as const;
    writeField(light, "object", angle, 30);
    expect(readField(light, "object", angle)).toBeCloseTo(30);
    expect(readField(light, "object", { key: "color", label: "c", kind: "color" })).toBe("#ffffff");
  });
});

describe("sharedCount", () => {
  it("is 2 for a material shared by two meshes", () => {
    const material = new MeshStandardMaterial();
    const root = new Scene();
    const group = new Group();
    group.add(new Mesh(new BoxGeometry(), material));
    root.add(group, new Mesh(new BoxGeometry(), material), new Mesh(new BoxGeometry()));
    expect(sharedCount(root, material)).toBe(2);
    expect(targetOf(group, "material")).toBeUndefined();
  });
});

describe("ADD_ITEMS", () => {
  it("makes every kind the add menu lists, each with its own geometry and material", () => {
    expect(ADD_ITEMS.map((i) => i.label)).toEqual([
      "Group",
      "Box",
      "Sphere",
      "Cylinder",
      "Cone",
      "Capsule",
      "Torus",
      "Plane",
      "Circle",
      "Ring",
      "Ambient light",
      "Hemisphere light",
      "Directional light",
      "Point light",
      "Spot light",
      "Perspective camera",
    ]);
    for (const item of ADD_ITEMS) {
      const object = item.make();
      expect(object.name).not.toBe("");
      expect(object).not.toBe(item.make());
    }
    const torus = ADD_ITEMS.find((i) => i.label === "Torus")?.make();
    expect(torus?.type).toBe("Mesh");
    expect(fieldsFor(torus!).map((g) => g.group)).toEqual(["Object", "Geometry", "Material"]);
  });
});

describe("paramFields", () => {
  it("types each param by its default", () => {
    class Thing extends Script {
      static params = {
        speed: 1,
        on: true,
        tint: "#ff0000",
        label: "hi",
        mode: { choice: ["a", "b"], value: "a" },
      };
    }
    expect(paramFields(Thing)).toEqual([
      { key: "speed", label: "speed", kind: "number" },
      { key: "on", label: "on", kind: "boolean" },
      { key: "tint", label: "tint", kind: "color" },
      { key: "label", label: "label", kind: "text" },
      { key: "mode", label: "mode", kind: "choice", options: ["a", "b"] },
    ]);
  });

  it("has no fields for an unknown script", () => {
    expect(paramFields(undefined)).toEqual([]);
  });
});
