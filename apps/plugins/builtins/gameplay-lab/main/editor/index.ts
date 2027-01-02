import { runtime } from "./kernel/runtime";
import { compile } from "./kernel/compile";
import { apply } from "./kernel/editing";
import type { LogicModule } from "./extension";
import {
  freeze,
  type Game,
  type EditCommand,
  type EditTarget,
  type ParseResult,
} from "./protocol";
import { register } from "./kernel/registry";
import { createBlank, problemOf, readDocument } from "./kernel/document";
import { planIds } from "./kernel/references";
import { inspect, referenceReport } from "./kernel/inspection";
import { validate } from "./kernel/validation";
export * from "./protocol";

export function createEditor({ modules }: { modules: LogicModule[] }) {
  const registry = register(modules);
  const plans = new WeakSet<ReturnType<typeof compile>>();
  const service = runtime(registry);
  return {
    createBlank,
    ...service,
    compile(game: Game) {
      const plan = compile(registry, game);
      plans.add(plan);
      return plan;
    },
    start(...args: Parameters<typeof service.start>) {
      if (!plans.has(args[0]))
        throw Error("编译结果属于其他引擎，请在当前引擎重新编译");
      return service.start(...args);
    },
    describe: () => registry.catalog,
    parse(value: unknown): ParseResult {
      try {
        const { game, notes } = readDocument(value);
        const checked = validate(registry, game);
        const diagnostics = [...notes, ...checked.diagnostics];
        if (!checked.saveable) return { ok: false, diagnostics };
        return {
          ok: true,
          game: freeze(game),
          diagnostics,
          readOnly:
            notes.length > 0 ||
            diagnostics.some(
              (d) =>
                d.code === "UNKNOWN_DEFINITION" || d.code === "MODULE_MISSING",
            ),
        };
      } catch (e) {
        return { ok: false, diagnostics: [problemOf(e)] };
      }
    },
    serialize(game: Game) {
      const result = validate(registry, game);
      if (!result.saveable) throw new Error(result.diagnostics[0].message);
      return structuredClone(game);
    },
    validate: (game: Game, mode?: "draft" | "run") =>
      validate(registry, game, mode),
    planIds,
    references: (game: Game, t: EditTarget) =>
      referenceReport(registry, game, t),
    apply: (game: Game, command: EditCommand) => apply(registry, game, command),
    inspect: (game: Game, t: EditTarget) => inspect(registry, game, t),
  };
}
export type Editor = ReturnType<typeof createEditor>;
