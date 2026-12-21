import type { ScriptClass } from "@couch/engine";
import {
  AmbientLight,
  BoxGeometry,
  CapsuleGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  MathUtils,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  RingGeometry,
  SphereGeometry,
  SpotLight,
  TorusGeometry,
} from "three";
import type { BufferGeometry, Material, Object3D } from "three";

export interface Field {
  /** The property on the target (`geometry.parameters` key for geometry). */
  key: string;
  label: string;
  kind: "number" | "color" | "boolean" | "text" | "vec3" | "degrees" | "choice";
  options?: Array<string>;
}

export type Target = "object" | "geometry" | "material";
export type Triple = [number, number, number];
/** A field's value: `degrees` is in degrees (a number or three of them), `color` is `#rrggbb`. */
export type FieldValue = number | string | boolean | Triple;

export interface FieldGroup {
  group: "Object" | "Geometry" | "Material" | "Light" | "Camera";
  target: Target;
  fields: Array<Field>;
}

const field = (key: string, kind: Field["kind"]): Field => ({ key, label: key, kind });

const OBJECT_FIELDS: Array<Field> = [
  field("name", "text"),
  field("visible", "boolean"),
  field("position", "vec3"),
  field("rotation", "degrees"),
  field("scale", "vec3"),
  field("castShadow", "boolean"),
  field("receiveShadow", "boolean"),
];

const MATERIAL_FIELDS: Array<Field> = [
  field("color", "color"),
  field("emissive", "color"),
  field("emissiveIntensity", "number"),
  field("roughness", "number"),
  field("metalness", "number"),
  field("opacity", "number"),
  field("transparent", "boolean"),
  field("wireframe", "boolean"),
];

const LIGHT_FIELDS: Array<Field> = [
  field("color", "color"),
  field("groundColor", "color"),
  field("intensity", "number"),
  field("distance", "number"),
  field("decay", "number"),
  field("angle", "degrees"),
  field("penumbra", "number"),
];

const CAMERA_FIELDS: Array<Field> = [
  field("fov", "number"),
  field("near", "number"),
  field("far", "number"),
];

function isMesh(object: Object3D): object is Mesh {
  return "isMesh" in object && object.isMesh === true;
}

function isLight(object: Object3D): boolean {
  return "isLight" in object && object.isLight === true;
}

function isCamera(object: Object3D): boolean {
  return "isCamera" in object && object.isCamera === true;
}

/** The first material of a mesh (the inspector edits one); nothing for any other object. */
export function materialOf(object: Object3D): Material | undefined {
  if (!isMesh(object)) {
    return undefined;
  }
  return Array.isArray(object.material) ? object.material[0] : object.material;
}

/** What a group's fields read and write. */
export type Owner = Object3D | BufferGeometry | Material;

/** What a group's fields read and write: the object, its mesh's geometry or its mesh's material. */
export function targetOf(object: Object3D, target: Target): Owner | undefined {
  if (target === "object") {
    return object;
  }
  if (!isMesh(object)) {
    return undefined;
  }
  return target === "geometry" ? object.geometry : materialOf(object);
}

/** The geometries the inspector can rebuild from their `parameters`, by Three.js type name. */
const GEOMETRIES = new Map<string, { fromJSON(data: never): BufferGeometry }>([
  ["BoxGeometry", BoxGeometry],
  ["SphereGeometry", SphereGeometry],
  ["CylinderGeometry", CylinderGeometry],
  ["ConeGeometry", ConeGeometry],
  ["CapsuleGeometry", CapsuleGeometry],
  ["TorusGeometry", TorusGeometry],
  ["PlaneGeometry", PlaneGeometry],
  ["CircleGeometry", CircleGeometry],
  ["RingGeometry", RingGeometry],
]);

type GeometryParameters = Record<string, number | boolean>;

/** The numbers and flags in a geometry's `parameters`: the ones the inspector edits. */
function parametersOf(geometry: BufferGeometry): GeometryParameters {
  // The rebuildable geometries all carry `parameters`; `GEOMETRIES` gates every caller.
  // oxlint-disable-next-line quality/no-reflect-get
  const parameters: unknown = Reflect.get(geometry, "parameters");
  if (typeof parameters !== "object" || parameters === null) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(parameters).filter(
      (entry): entry is [string, number | boolean] =>
        typeof entry[1] === "number" || typeof entry[1] === "boolean",
    ),
  );
}

function geometryFields(geometry: BufferGeometry): Array<Field> {
  if (!GEOMETRIES.has(geometry.type)) {
    return [];
  }
  return Object.entries(parametersOf(geometry)).map(([key, value]) =>
    field(key, typeof value === "number" ? "number" : "boolean"),
  );
}

function present(target: Owner | undefined, fields: Array<Field>): Array<Field> {
  return fields.filter(({ key }) => target !== undefined && key in target);
}

/** The fields to show for `object`, grouped, in order. Light, Camera, Geometry and Material only where they apply. */
export function fieldsFor(object: Object3D): Array<FieldGroup> {
  const groups: Array<FieldGroup> = [{ group: "Object", target: "object", fields: OBJECT_FIELDS }];
  if (isMesh(object)) {
    const geometry = geometryFields(object.geometry);
    if (geometry.length > 0) {
      groups.push({ group: "Geometry", target: "geometry", fields: geometry });
    }
    groups.push({
      group: "Material",
      target: "material",
      fields: present(materialOf(object), MATERIAL_FIELDS),
    });
  }
  if (isLight(object)) {
    groups.push({ group: "Light", target: "object", fields: present(object, LIGHT_FIELDS) });
  }
  if (isCamera(object)) {
    groups.push({ group: "Camera", target: "object", fields: present(object, CAMERA_FIELDS) });
  }
  return groups;
}

/** A Three.js vector or euler. */
interface Settable {
  x: number;
  y: number;
  z: number;
  set(x: number, y: number, z: number): void;
}

/** A Three.js colour. */
interface Colour {
  getHexString(): string;
  set(value: string): void;
}

type Prop = Settable | Colour | number | string | boolean | undefined;

/** The property `key` of `owner`, narrowed to the kinds a field can show. */
function propOf(owner: Owner, key: string): Prop {
  // The descriptors name properties by key, one list per family, not one accessor per class.
  // oxlint-disable-next-line quality/no-reflect-get
  const value: unknown = Reflect.get(owner, key);
  if (typeof value === "number" || typeof value === "string" || typeof value === "boolean") {
    return value;
  }
  if (typeof value !== "object" || value === null || !("set" in value)) {
    return undefined;
  }
  if ("isColor" in value && "getHexString" in value) {
    // Three.js's `Color`: its `set` takes a CSS colour string.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    return value as Colour;
  }
  // Three.js's `Vector3` and `Euler` carry `x`, `y`, `z` and `set(x, y, z)`.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return "x" in value ? (value as Settable) : undefined;
}

function isColour(value: Settable | Colour): value is Colour {
  return "getHexString" in value;
}

const toDegrees = (radians: number) => MathUtils.radToDeg(radians);

/** The field's current value on its target. */
export function readField(object: Object3D, target: Target, f: Field): FieldValue {
  const owner = targetOf(object, target);
  // A geometry's fields live in its `parameters`, not on the geometry.
  const value =
    owner === undefined
      ? undefined
      : target === "geometry" && isMesh(object)
        ? parametersOf(object.geometry)[f.key]
        : propOf(owner, f.key);
  if (typeof value === "object") {
    if (isColour(value)) {
      return `#${value.getHexString()}`;
    }
    const { x, y, z } = value;
    return f.kind === "degrees" ? [toDegrees(x), toDegrees(y), toDegrees(z)] : [x, y, z];
  }
  if (typeof value === "number") {
    return f.kind === "degrees" ? toDegrees(value) : value;
  }
  return value ?? "";
}

function isTriple(value: FieldValue): value is Triple {
  return Array.isArray(value);
}

/** Rebuilds the mesh's geometry with `key` changed. The new geometry keeps the old one's uuid and name. */
function rebuild(mesh: Mesh, key: string, value: FieldValue): void {
  const old = mesh.geometry;
  // The parameters are the geometry's own, which is what its `fromJSON` takes.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  const data = { ...parametersOf(old), [key]: value } as never;
  const geometry = GEOMETRIES.get(old.type)?.fromJSON(data);
  if (geometry === undefined) {
    return;
  }
  geometry.uuid = old.uuid;
  geometry.name = old.name;
  // Like a shared material, a shared geometry changes for every mesh that uses it.
  let top: Object3D = mesh;
  while (top.parent !== null) {
    top = top.parent;
  }
  top.traverse((object) => {
    if (isMesh(object) && object.geometry === old) {
      object.geometry = geometry;
    }
  });
  old.dispose();
}

/** Sets the field on its target. A material is edited in place, so every mesh sharing it changes. */
export function writeField(object: Object3D, target: Target, f: Field, value: FieldValue): void {
  if (target === "geometry") {
    if (isMesh(object)) {
      rebuild(object, f.key, value);
    }
    return;
  }
  const owner = targetOf(object, target);
  if (owner === undefined) {
    return;
  }
  const current = propOf(owner, f.key);
  if (typeof current === "object") {
    if (isColour(current) && typeof value === "string") {
      current.set(value);
    } else if (!isColour(current) && isTriple(value)) {
      const [x, y, z] = f.kind === "degrees" ? value.map(MathUtils.degToRad) : value;
      current.set(x, y, z);
    }
  } else if (f.kind === "degrees" && typeof value === "number") {
    Reflect.set(owner, f.key, MathUtils.degToRad(value));
  } else {
    Reflect.set(owner, f.key, value);
  }
}

/** How many objects under `root` use `material`. */
export function sharedCount(root: Object3D, material: Material): number {
  let count = 0;
  root.traverse((object) => {
    if (isMesh(object)) {
      const used = Array.isArray(object.material) ? object.material : [object.material];
      if (used.includes(material)) {
        count++;
      }
    }
  });
  return count;
}

/** One field per param of a script, typed by the param's default; a `#…` string is a colour. An unknown script (no class) has none. */
export function paramFields(cls: ScriptClass | undefined): Array<Field> {
  if (cls === undefined) {
    return [];
  }
  return Object.entries(cls.params).map(([key, def]): Field => {
    if (typeof def === "object") {
      return { key, label: key, kind: "choice", options: [...def.choice] };
    }
    if (typeof def === "number") {
      return field(key, "number");
    }
    if (typeof def === "boolean") {
      return field(key, "boolean");
    }
    return field(key, def.startsWith("#") ? "color" : "text");
  });
}

function named<T extends Object3D>(name: string, object: T): T {
  object.name = name;
  return object;
}

function meshOf(name: string, geometry: BufferGeometry): Mesh {
  return named(name, new Mesh(geometry, new MeshStandardMaterial()));
}

/** What the add menu offers, in order. Each `make()` builds a fresh object with its own geometry and material. */
export const ADD_ITEMS: Array<{ label: string; make(): Object3D }> = [
  { label: "Group", make: () => named("Group", new Group()) },
  { label: "Box", make: () => meshOf("Box", new BoxGeometry()) },
  { label: "Sphere", make: () => meshOf("Sphere", new SphereGeometry(0.5, 32, 16)) },
  { label: "Cylinder", make: () => meshOf("Cylinder", new CylinderGeometry(0.5, 0.5, 1, 32)) },
  { label: "Cone", make: () => meshOf("Cone", new ConeGeometry(0.5, 1, 32)) },
  { label: "Capsule", make: () => meshOf("Capsule", new CapsuleGeometry(0.5, 1)) },
  { label: "Torus", make: () => meshOf("Torus", new TorusGeometry(0.5, 0.2, 16, 48)) },
  { label: "Plane", make: () => meshOf("Plane", new PlaneGeometry()) },
  { label: "Circle", make: () => meshOf("Circle", new CircleGeometry(0.5, 32)) },
  { label: "Ring", make: () => meshOf("Ring", new RingGeometry(0.25, 0.5, 32)) },
  { label: "Ambient light", make: () => named("Ambient light", new AmbientLight()) },
  { label: "Hemisphere light", make: () => named("Hemisphere light", new HemisphereLight()) },
  { label: "Directional light", make: () => named("Directional light", new DirectionalLight()) },
  { label: "Point light", make: () => named("Point light", new PointLight()) },
  { label: "Spot light", make: () => named("Spot light", new SpotLight()) },
  { label: "Perspective camera", make: () => named("Perspective camera", new PerspectiveCamera()) },
];
