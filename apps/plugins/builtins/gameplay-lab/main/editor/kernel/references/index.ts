import {
  isObject,
  sameTarget,
  readPath,
  type EditTarget,
  type Game,
  type IdRequest,
  type Node,
  type Scene,
  type Path,
  type Reference,
  type ReferenceReport,
} from "../../protocol";
import { Problem } from "../document";

export function target(
  kind: EditTarget["kind"],
  id: string,
  sceneId?: string,
  prototypeId?: string,
): EditTarget {
  return {
    kind,
    id,
    ...(sceneId ? { sceneId } : {}),
    ...(prototypeId ? { prototypeId } : {}),
  };
}
export function key(t: EditTarget) {
  return JSON.stringify([t.kind, t.sceneId, t.prototypeId, t.id]);
}
export type Index = ReturnType<typeof indexGame>;
export function indexGame(game: Game) {
  const objects = new Map<string, { target: EditTarget; path: Path }>();
  const duplicates: Path[] = [];
  const refs: Reference[] = [];
  const add = (t: EditTarget, path: Path) => {
    if (objects.has(key(t))) duplicates.push(path);
    objects.set(key(t), { target: t, path });
  };
  add(target("game", "game"), []);
  const link = (
    source: EditTarget,
    to: EditTarget,
    path: Path,
    kind: Reference["kind"] = "use",
  ) => refs.push({ source, target: to, path, kind });
  const attr = (id: string, s?: Scene) =>
    target(
      "attribute",
      id,
      s?.attributes.some((a) => a.id === id) ? s.id : undefined,
    );
  function scan(v: unknown, source: EditTarget, path: Path, s?: Scene) {
    if (Array.isArray(v)) {
      v.forEach((item, i) => scan(item, source, [...path, i], s));
      return;
    }
    if (!isObject(v)) return;
    const use = (k: string, t: EditTarget, kind: Reference["kind"] = "use") =>
      link(source, t, [...path, k], kind);
    if (typeof v.id === "string") {
      switch (v.ref) {
        case "node":
          use("id", target("node", v.id, s?.id));
          break;
        case "scene":
        case "global":
        case "prototype":
        case "asset":
          use("id", target(v.ref, v.id));
          break;
        case "param":
          use(
            "id",
            target("param", v.id, v.scope === "scene" ? s?.id : undefined),
          );
          break;
        case "attr":
          use("id", attr(v.id, s));
          break;
      }
    }
    if (
      typeof v.prototypeId === "string" &&
      (v.ref === "count" || v.type === "instances")
    )
      use("prototypeId", target("prototype", v.prototypeId));
    if (isObject(v.initial)) {
      for (const name of Object.keys(v.initial))
        link(source, attr(name, s), [...path, "initial", name], "owner");
    }
    if (
      v.ref === "prop" &&
      v.of === "self" &&
      s &&
      source.kind === "rule" &&
      typeof v.key === "string"
    ) {
      const id = s.rules.find((r) => r.id === source.id)?.ownerId;
      if (id) link(source, target("node", id, s.id), path, "indirect");
    }
    for (const [k, item] of Object.entries(v))
      scan(item, source, [...path, k], s);
  }
  function rules(
    list: Game["rules"],
    base: Path,
    s?: Scene,
    prototypeId?: string,
  ) {
    list?.forEach((rule, i) => {
      const t = target("rule", rule.id, s?.id, prototypeId);
      const path = [...base, "rules", i];
      add(t, path);
      if (rule.ownerId)
        link(
          t,
          target("node", rule.ownerId, s?.id),
          [...path, "ownerId"],
          "owner",
        );
      if (rule.ownerPrototypeId)
        link(
          t,
          target("prototype", rule.ownerPrototypeId),
          [...path, "ownerPrototypeId"],
          "owner",
        );
      scan(rule, t, path, s);
    });
  }
  function common(v: Scene | Game, path: Path, s?: Scene) {
    v.parameters.forEach((a, i) =>
      add(target("param", a.id, s?.id), [...path, "parameters", i]),
    );
    v.attributes.forEach((a, i) =>
      add(target("attribute", a.id, s?.id), [...path, "attributes", i]),
    );
    rules(v.rules, path, s);
    v.authoring?.positions?.forEach(({ nodeId }, i) =>
      link(
        s ? target("scene", s.id) : target("game", "game"),
        target("node", nodeId, s?.id),
        [...path, "authoring", "positions", i, "nodeId"],
        "layout",
      ),
    );
    v.authoring?.fields?.forEach((f, i) => {
      const t = target("field", f.id, s?.id),
        p = [...path, "authoring", "fields", i],
        b = f.target;
      add(t, p);
      if (b.kind === "param")
        link(
          t,
          target("param", b.id, b.scope === "scene" ? s?.id : undefined),
          [...p, "target", "id"],
          "authoring",
        );
      else if (b.kind === "globalInitial")
        link(t, target("global", b.id), [...p, "target", "id"], "authoring");
      else {
        link(
          t,
          target("node", b.nodeId, s?.id),
          [...p, "target", "nodeId"],
          "authoring",
        );
        if (b.kind === "initial")
          link(
            t,
            attr(b.attributeId, s),
            [...p, "target", "attributeId"],
            "authoring",
          );
      }
    });
  }
  common(game, []);
  link(target("game", "game"), target("scene", game.entrySceneId), [
    "entrySceneId",
  ]);
  game.globals.forEach((g, i) => {
    const t = target("global", g.id),
      p = ["globals", i];
    add(t, p);
    scan(g, t, p);
  });
  game.prototypes.forEach((proto, i) => {
    const t = target("prototype", proto.id),
      p = ["prototypes", i];
    add(t, p);
    const { rules: list, ...node } = proto;
    scan(node, t, p);
    rules(list, p, undefined, proto.id);
  });
  game.scenes.forEach((scene, i) => {
    const base = ["scenes", i];
    add(target("scene", scene.id), base);
    common(scene, base, scene);
    function visit(node: Node, path: Path) {
      const t = target("node", node.id, scene.id);
      add(t, path);
      const { children, ...local } = node;
      scan(local, t, path, scene);
      children?.forEach((child, j) => visit(child, [...path, "children", j]));
    }
    visit(scene.root, [...base, "root"]);
  });
  return { refs, objects, duplicates };
}
export function references(
  { refs }: Index,
  t: EditTarget,
  complete = true,
): ReferenceReport {
  return {
    uses: refs.filter((r) => sameTarget(r.target, t)),
    dependencies: refs.filter((r) => sameTarget(r.source, t)),
    complete,
  };
}
export function allocator(index: Index) {
  const used = new Set([
    ...index.objects.keys(),
    ...index.refs.map((r) => key(r.target)),
  ]);
  const localAttributes = new Set(
    [...index.objects.values()]
      .filter(({ target: t }) => t.kind === "attribute" && t.sceneId)
      .map(({ target: t }) => t.id),
  );
  return ({ base, ...scope }: IdRequest) => {
    if (!base.trim()) throw new Problem("BAD_ID", "标识不能为空");
    let id = base,
      n = 1;
    while (
      used.has(key({ ...scope, id })) ||
      (scope.kind === "attribute" &&
        (scope.sceneId
          ? used.has(key(target("attribute", id)))
          : localAttributes.has(id)))
    )
      id = base + "-" + ++n;
    if (scope.kind === "attribute" && scope.sceneId) localAttributes.add(id);
    used.add(key({ ...scope, id }));
    return id;
  };
}
export function planIds(game: Game, requests: IdRequest[]) {
  return requests.map(allocator(indexGame(game)));
}

// The index distinguishes keys in initial maps from values. Never replace arbitrary strings.
export function rewrite(game: Game, index: Index, map: Map<string, string>) {
  for (const { target: t, path } of index.objects.values()) {
    const id = map.get(key(t));
    if (id && t.kind !== "game")
      (readPath(game, path) as { id: string }).id = id;
  }
  const renamed = new Map<Record<string, unknown>, Map<string, string>>();
  for (const ref of index.refs) {
    const id = map.get(key(ref.target));
    if (!id || ref.kind === "indirect") continue;
    const path = ref.path,
      k = String(path.at(-1));
    const record = readPath(game, path.slice(0, -1)) as Record<string, unknown>;
    if (ref.target.kind === "attribute" && ref.kind === "owner") {
      if (id !== k) {
        const keys = renamed.get(record) ?? new Map<string, string>();
        keys.set(k, id);
        renamed.set(record, keys);
      }
    } else record[k] = id;
  }
  // Move all attribute keys together, including overlapping renames a → a-2 → a-3.
  for (const [record, keys] of renamed) {
    const entries = Object.entries(record).map(
      ([k, v]) => [keys.get(k) ?? k, v] as const,
    );
    if (new Set(entries.map(([k]) => k)).size !== entries.length)
      throw new Problem("DUPLICATE_ID", "属性映射发生冲突");
    for (const k of keys.keys()) delete record[k];
    for (const [k, v] of entries)
      Object.defineProperty(record, k, {
        value: v,
        configurable: true,
        writable: true,
        enumerable: true,
      });
  }
}
