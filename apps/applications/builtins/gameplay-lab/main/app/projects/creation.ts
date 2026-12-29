import type { Editor } from "../../editor";
import {
  freeze,
  type EditCommand,
  type ImportScene,
} from "../../editor/protocol";
import type {
  AssetSource,
  Catalog,
  InputValues,
  SceneInputs,
} from "../../templates/contracts";
import { assetIssues, newAsset, sameBytes } from "./assets";
import { ProjectError, type Asset, type Content } from "./project";

function unpack(source: AssetSource) {
  // Template media are bundled with the application. No path or remote URL is accepted.
  const match = /^data:([^,;]+);base64,([a-zA-Z0-9+/=]+)$/.exec(source.source);
  if (!match || match[1] !== source.type)
    throw new ProjectError("MISSING_ASSET", "无法读取模板资源 · " + source.id);
  const chars = atob(match[2]);
  return Uint8Array.from(chars, (c) => c.charCodeAt(0));
}
async function prepare(
  sources: AssetSource[],
  previous: readonly Asset[] = [],
) {
  const assets = [...previous],
    mapping = new Map<string, string>();
  for (const src of sources) {
    if (mapping.has(src.id))
      throw new ProjectError("DUPLICATE_ASSET", "模板资源标识重复");
    let id = src.id,
      i = 1;
    while (assets.some((a) => a.id === id)) id = src.id + "-" + ++i;
    mapping.set(src.id, id);
    let bytes;
    try {
      bytes = unpack(src);
    } catch (e) {
      if (src.required) throw e;
      continue;
    }
    let duplicate: Asset | undefined;
    for (const a of assets)
      if (a.type === src.type && a.blob && (await sameBytes(a.blob, bytes))) {
        duplicate = a;
        break;
      }
    assets.push(
      duplicate
        ? Object.freeze({ ...duplicate, id })
        : newAsset(id, new Blob([bytes], { type: src.type })),
    );
  }
  return {
    assets: Object.freeze(assets),
    assetMap: Object.fromEntries(mapping),
  };
}
export type NewGame = {
  templateId?: string;
  inputs?: InputValues;
  seed?: number;
  name?: string;
};
export type SceneAddition = {
  templateId: string;
  bindings?: SceneInputs["bindings"];
  inputs?: InputValues;
  seed?: number;
};
export type PreparedEdit = { command: EditCommand; assets: readonly Asset[] };

export function createCreation(editor: Editor, catalog: Catalog) {
  function manifest(id: string) {
    const m = catalog.get(id),
      modules = editor.describe().modules;
    for (const [name, major] of Object.entries(m.requires))
      if (modules[name] !== major)
        throw new ProjectError(
          "MODULE_MISSING",
          "模板需要 " + name + "@" + major,
        );
    return m;
  }
  return {
    templates: catalog.list,
    openingAdvice: catalog.openingAdvice,
    async create(options: NewGame = {}): Promise<Content> {
      const { templateId, inputs, seed } = options;
      const template = templateId ? manifest(templateId) : undefined;
      const name = options.name?.trim() || template?.title || "我的游戏";
      const output = templateId
        ? catalog.game(templateId, inputs, seed)
        : { game: editor.createBlank({ title: name }), assets: [] };
      const game = output.game;
      const { assets } = await prepare(output.assets);
      const check = editor.validate(game, "run");
      const problem = [
        ...check.diagnostics,
        ...assetIssues(check.assetUses, assets),
      ].find((d) => d.blocks.includes("play"));
      if (problem) throw new ProjectError(problem.code, problem.message);
      return Object.freeze({ game: freeze(game), assets, name });
    },
    async scene(
      content: Content,
      request: SceneAddition,
    ): Promise<PreparedEdit> {
      const { templateId, inputs, seed, bindings = {} } = request;
      const m = manifest(templateId);
      for (const b of Object.values(bindings))
        if (!content.game.scenes.some((s) => s.id === b.id))
          throw new ProjectError("MISSING_TARGET", "绑定的场景已移除");
      const [sceneId] = editor.planIds(content.game, [
        { kind: "scene", base: m.id },
      ]);
      const output = catalog.scene(
        templateId,
        { sceneId, bindings },
        inputs,
        seed,
      );
      const { assets, assetMap } = await prepare(output.assets, content.assets);
      const command: ImportScene = {
        type: "importScene",
        fragment: { scene: output.scene, shared: output.shared },
        assetMap,
        newSceneId: sceneId,
        acknowledgeGameRules: true,
      };
      return { command, assets };
    },
  };
}
export type Creation = ReturnType<typeof createCreation>;
