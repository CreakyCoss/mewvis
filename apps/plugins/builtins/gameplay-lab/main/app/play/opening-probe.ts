import type { Editor, Game, Command } from "../../editor";
import type { OpeningProbe } from "../../renderer/contracts";
import { differences } from "./retest";

// All probes share an immutable opening. A probe never advances the user's run
// or its random seed, and only reports values visible in the player projection.
export function openingProbe(
  editor: Editor,
  game: Game,
): OpeningProbe | undefined {
  try {
    const plan = editor.compile(game);
    const { run, records } = editor.start(plan, {
      runId: "opening-preview",
      seed: 1,
    });
    const projection = editor.query(plan, run);
    const commands = editor.commands(plan, run);
    const samples = new Map<Command, ReturnType<OpeningProbe["inspect"]>>();
    return {
      projection,
      commands,
      inspect(command) {
        if (command.disabled || command.manual || !commands.includes(command))
          return;
        if (samples.has(command)) return samples.get(command);
        const step = editor.step(plan, run, command.input);
        const next = editor.query(plan, step.run);
        const report = {
          changes: differences(projection, next),
          message:
            next.result?.message ??
            step.records.flatMap((r) => r.reports).at(-1),
          sampled:
            records.some((r) => r.draws.length) ||
            step.records.some((r) => r.draws.length),
          fault: step.error?.message,
        };
        samples.set(command, report);
        return report;
      },
    };
  } catch {
    // Incomplete projects remain editable. The project check and full trial
    // supply diagnostics when the opening cannot be compiled or started.
    return;
  }
}
