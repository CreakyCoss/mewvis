import type { Editor, Scalar } from "../../editor";
import type {
  AssetReader,
  Observation,
  TrialHost,
  TrialSummary,
} from "../../renderer/contracts";
import { createPlayHost } from "./play-host";
import type { RunSession } from "./run-session";

/** A trial is a private run. Only stable object identities and globals are comparable. */
export function createTrialHost(
  editor: Editor,
  session: RunSession,
  reader: AssetReader,
  note?: string,
): TrialHost {
  function summarize(): TrialSummary {
    const entries = session.history();
    const labels = [
      "开局",
      ...entries.map((r) => (r.input ? r.label : "推进 " + r.ticks + " 刻")),
    ];
    const reports = [
      session.initial.records,
      ...entries.map((r) => r.records),
    ].map((frames) => frames.flatMap((t) => t.reports));
    const metrics = new Map<string, Observation>();
    const runs = [session.initial.run, ...entries.map((e) => e.after)];
    runs.forEach((run, index) => {
      const p = editor.query(session.plan, run);
      function add(parts: string[], label: string, value: Scalar) {
        const id = JSON.stringify(parts);
        let row = metrics.get(id);
        if (!row) {
          row = { id, label, values: Array(runs.length) };
          metrics.set(id, row);
        }
        row.values[index] = value;
      }
      for (const [id, value] of Object.entries(p.globals))
        add(["global", id], "整局 · " + (p.labels[id] ?? id), value);
      for (const entity of p.entities)
        if (typeof entity.id === "string") {
          for (const [key, v] of Object.entries(entity.attrs))
            add(
              [p.sceneId, entity.id, key],
              entity.name + " · " + (p.labels[key] ?? key),
              v,
            );
        }
    });
    return {
      labels,
      reports,
      seed: session.seed,
      metrics: [...metrics.values()],
      outcome: session.current().result?.message,
      note: session.read().fault ?? note,
    };
  }
  return {
    ...createPlayHost(session, reader),
    summarize,
    rewind: session.rewind,
    advance: session.plan.game.clock
      ? (ticks) => {
          session.advance(ticks);
        }
      : undefined,
  };
}
