import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

test("the game design entrance plays a complete baseline game without the application or UI", async () => {
  const { metafile, outputFiles } = await build({
    absWorkingDir: fileURLToPath(new URL("../../", import.meta.url)),
    entryPoints: ["main/game-design/index.ts"],
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    metafile: true,
    write: false,
  });
  const dependencies = Object.keys(metafile.inputs);
  assert.deepEqual(
    dependencies.filter((file) =>
      /^(main\/(app|frameworks|validation)\/)|\/ui\/|\/react@|\/packages\/app\/sdk\//.test(
        file,
      ),
    ),
    [],
  );
  const {
    boardEconomy: f,
    branchingStory,
    cardScoring,
    doudizhu,
    resourceDevelopment,
    structures,
  } = await import(
    `data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString("base64")}`
  );
  assert.equal(branchingStory.branchingStoryDefinition.id, "branching-story");
  assert.equal(cardScoring.cardScoringDefinition.id, "card-scoring");
  assert.equal(doudizhu.doudizhuDefinition.id, "doudizhu");
  assert.equal(
    resourceDevelopment.resourceDevelopmentDefinition.id,
    "resource-development",
  );
  assert.equal(typeof structures.createStructureRegistry, "function");
  const model = f.createBoardBaseline();
  const original = structuredClone(model);
  assert.deepEqual(f.validateBoard(model), []);
  let session = f.newBoardSession(model, 42);
  const eventTypes = new Set();
  while (
    !session.final.outcome &&
    session.decisions.length < model.rules.maxTurns * 2
  ) {
    const view = f.observeBoard(
      session.model,
      session.final,
      session.final.actor,
    );
    const command = f.chooseBoard(session.model, view);
    assert.deepEqual(
      f
        .boardCommands(session.model, view)
        .some(
          (legal) =>
            legal.type === command.type && legal.player === command.player,
        ),
      true,
    );
    session = f.advanceBoardSession(session, command, "basic");
    for (const event of session.final.events) eventTypes.add(event.type);
  }
  assert.ok(session.final.outcome);
  assert.ok(eventTypes.has("buy") && eventTypes.has("rent"));
  assert.deepEqual(f.boardReplay(session), session.final);
  assert.deepEqual(model, original);
  model.tiles[1].rent = 1;
  assert.deepEqual(f.createBoardBaseline(), original);
  assert.deepEqual(session.model, original);
});
