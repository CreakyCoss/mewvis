import {
  byId,
  equal,
  nodes,
  readPath,
  sameTarget,
  type EditTarget,
  type Game,
  type ImportScene,
  type Node,
  type Scene,
} from "../../protocol";
import { Problem } from "../document";
import { allocator, indexGame, key, rewrite, target } from "../references";
export function copyTree(
  doc: Game,
  s: Scene,
  root: Node,
  dest: Scene,
  parent: Node,
  map: Map<string, string>,
  at?: number,
) {
  const ids = new Set(nodes(root).map((x) => x.id));
  const draft = structuredClone(doc);
  const other = byId(draft.scenes, s.id)!;
  const tree = byId(nodes(other.root), root.id)!;
  const related = other.rules.filter((r) => r.ownerId && ids.has(r.ownerId));
  const positions =
    other.authoring?.positions?.filter((p) => ids.has(p.nodeId)) ?? [];
  const alloc = allocator(indexGame(doc));
  for (const id of ids)
    map.set(
      key(target("node", id, s.id)),
      alloc({ kind: "node", base: id, sceneId: dest.id }),
    );
  for (const r of related)
    map.set(
      key(target("rule", r.id, s.id)),
      alloc({ kind: "rule", base: r.id, sceneId: dest.id }),
    );
  const index = indexGame(draft);
  if (dest !== s) {
    const rules = new Set(related.map((r) => r.id));
    for (const { source, target: t } of index.refs) {
      if (
        source.sceneId !== s.id ||
        !(
          (source.kind === "node" && ids.has(source.id)) ||
          (source.kind === "rule" && rules.has(source.id))
        )
      )
        continue;
      if (t.sceneId === s.id && !(t.kind === "node" && ids.has(t.id)))
        throw new Problem(
          "EXTERNAL_BINDING",
          "跨场景复制需要先明确外部引用 · " + t.id,
        );
    }
  }
  rewrite(draft, index, map);
  const list = (parent.children ??= []);
  if (
    at !== undefined &&
    (!Number.isSafeInteger(at) || at < 0 || at > list.length)
  )
    throw new Problem("INVALID_INDEX", "复制位置无效");
  list.splice(at ?? list.length, 0, tree);
  dest.rules.push(...related);
  if (positions.length) {
    const pos = ((dest.authoring ??= {}).positions ??= []);
    pos.push(...positions.map((p) => ({ ...p, x: p.x + 24, y: p.y + 24 })));
  }
}
export function importScene(
  doc: Game,
  cmd: ImportScene,
  map: Map<string, string>,
) {
  const { shared, scene } = structuredClone(cmd.fragment);
  const source: Game = {
    ...shared,
    format: "mewvis.game",
    version: 1,
    title: "导入",
    entrySceneId: scene.id,
    scenes: [scene],
  };
  const alloc = allocator(indexGame(doc)),
    old = indexGame(doc),
    index = indexGame(source);
  if (index.duplicates.length)
    throw new Problem("DUPLICATE_ID", "导入内容包含重复的标识");
  if (shared.clock && doc.clock && !equal(shared.clock, doc.clock))
    throw new Problem("CLOCK_CONFLICT", "场景刻度与项目不一致");
  for (const [id, version] of Object.entries(shared.requires)) {
    if (doc.requires[id] && doc.requires[id] !== version)
      throw new Problem("MODULE_CONFLICT", "模块版本冲突 · " + id);
  }
  if (
    (shared.rules?.length || (shared.clock && !doc.clock)) &&
    !cmd.acknowledgeGameRules
  )
    throw new Problem("GAME_IMPACT", "请确认新增的整局规则和时钟");
  const reuse = new Set<string>();
  for (const { target: t, path } of index.objects.values()) {
    if (t.kind === "game" || t.sceneId || t.prototypeId) continue;
    const requested = t.kind === "scene" ? cmd.newSceneId : undefined;
    if (cmd.share?.some((x) => sameTarget(t, x))) {
      const previous = old.objects.get(key(t));
      if (
        !previous ||
        !equal(readPath(doc, previous.path), readPath(source, path))
      )
        throw new Problem("SHARE_CONFLICT", "共享定义不一致 · " + t.id);
      reuse.add(key(t));
      continue;
    }
    const id = alloc({ kind: t.kind, base: requested ?? t.id });
    if (requested && id !== requested)
      throw new Problem("DUPLICATE_ID", "指定标识不可用");
    map.set(key(t), id);
  }
  // The new scene can reuse other scenes' local IDs, but cannot shadow any shared attribute.
  for (const a of scene.attributes) {
    const id = alloc({
      kind: "attribute",
      sceneId: map.get(key(target("scene", scene.id)))!,
      base: a.id,
    });
    if (id !== a.id) map.set(key(target("attribute", a.id, scene.id)), id);
  }
  for (const [id, value] of Object.entries(cmd.assetMap ?? {}))
    map.set(key(target("asset", id)), value);
  rewrite(source, index, map);
  for (const { target: t, path } of index.objects.values()) {
    if (!reuse.has(key(t))) continue;
    const previous = old.objects.get(key(t))!;
    if (!equal(readPath(doc, previous.path), readPath(source, path)))
      throw new Problem("SHARE_CONFLICT", "共享定义的依赖被重映射 · " + t.id);
  }
  const unique = (kind: EditTarget["kind"]) => (x: { id: string }) =>
    !reuse.has(key(target(kind, x.id)));
  doc.parameters.push(...source.parameters.filter(unique("param")));
  doc.attributes.push(...source.attributes.filter(unique("attribute")));
  doc.globals.push(...source.globals.filter(unique("global")));
  doc.prototypes.push(...source.prototypes.filter(unique("prototype")));
  if (source.rules?.length)
    (doc.rules ??= []).push(...source.rules.filter(unique("rule")));
  if (source.clock) doc.clock = source.clock;
  doc.scenes.push(scene);
}
