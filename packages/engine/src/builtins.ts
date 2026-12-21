import { Collider } from "./collider.ts";
import type { ScriptRegistry } from "./script.ts";

export const builtinScripts: ScriptRegistry = { Collider };

/** The game's scripts plus the built-ins. A game script named like a built-in throws. */
export function withBuiltins(scripts: ScriptRegistry): ScriptRegistry {
  for (const name of Object.keys(scripts)) {
    if (Object.hasOwn(builtinScripts, name)) {
      throw new Error(`script "${name}" clashes with the built-in script of that name`);
    }
  }
  return { ...builtinScripts, ...scripts };
}
