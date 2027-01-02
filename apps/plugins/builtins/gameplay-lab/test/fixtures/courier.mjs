import { fixture } from "../helpers.mjs";
import { readFileSync } from "node:fs";
const manifest = fixture("templates.manifest.json");
const data = readFileSync(
  new URL("./template-project/assets/riverbank.webp", import.meta.url),
);
manifest.assets[0].source = "data:image/webp;base64," + data.toString("base64");
function build(req) {
  const { energy, layout, cost } = req.inputs;
  const wide = layout === "long";
  if (energy < cost * (wide ? 5 : 3))
    throw Object.assign(Error("起始体力不足"), { code: "TOO_LITTLE_ENERGY" });
  const game = fixture("courier.example.json");
  const scene = game.scenes[0];
  if (req.kind === "scene") {
    scene.id = req.sceneId;
    const source = fixture("template-project/project.json").game.scenes[1];
    scene.rules = source.rules;
    for (const rule of scene.rules)
      for (const action of rule.then)
        if (action.type === "core.enterScene")
          action.args.scene = req.bindings.returnTo;
  }
  const map = scene.root.children[0];
  map.props.width = wide ? 6 : 4;
  map.children.find((e) => e.id === "gate").props.x = map.props.width - 1;
  map.children.find((e) => e.id === "courier").initial.energy = energy;
  scene.parameters[0].value = cost;
  const { title, scenes, entrySceneId, version, format, ...shared } = game;
  return req.kind === "scene"
    ? { kind: "scene", shared, scene, assets: manifest.assets }
    : { kind: "game", game, assets: manifest.assets };
}
export const courier = { manifest, game: { build }, scene: { build } };
