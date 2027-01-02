import {
  byId,
  isObject,
  type Attribute,
  type Fields,
  type Game,
  type Scene,
  type Scalar,
  type Value,
} from "../../protocol";
import { Problem } from "../document";

export function within(def: Attribute, value: unknown): value is Scalar {
  switch (def.type) {
    case "integer":
    case "number":
      return (
        typeof value === "number" &&
        Number.isFinite(value) &&
        (def.type !== "integer" || Number.isSafeInteger(value)) &&
        value >= (def.min ?? -Infinity) &&
        value <= (def.max ?? Infinity)
      );
    case "enum":
      return typeof value === "string" && !!def.choices?.includes(value);
    default:
      return typeof value === def.type;
  }
}
export function resolveStatic(
  game: Game,
  scene: Scene | undefined,
  v: Value,
): Value {
  if (Array.isArray(v)) return v.map((x) => resolveStatic(game, scene, x));
  if (isObject(v) && v.ref === "param") {
    const p = byId(
      v.scope === "game" ? game.parameters : (scene?.parameters ?? []),
      String(v.id),
    );
    if (!p) throw new Problem("MISSING_PARAMETER", "缺少参数 " + v.id);
    return p.value;
  }
  return v;
}
export function resolveFields(
  game: Game,
  scene: Scene | undefined,
  v?: Fields,
): Fields {
  return Object.fromEntries(
    Object.entries(v ?? {}).map(([k, x]) => [k, resolveStatic(game, scene, x)]),
  );
}
