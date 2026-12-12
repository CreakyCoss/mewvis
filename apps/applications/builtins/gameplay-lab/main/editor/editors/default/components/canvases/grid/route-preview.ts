import {
  runAction,
  type Control,
  type Run,
} from "../../../../../core/runtime/session";
import { type SceneNode } from "../../../../../core/scene/model";

export function routePreviews(run: Run, grid: SceneNode, actions: Control[]) {
  return actions.flatMap((control) => {
    if (control.disabled) return [];
    const rules = run.rules.get(control.nodeId) ?? [];
    const command = rules.find((rule) => rule.id === control.id);
    if (!command) return [];
    const candidates =
      command.action.definition.id === "emit-signal"
        ? rules.filter(
            ({ event }) =>
              event.definition.id === "signal" &&
              event.props.name === command.action.props.name,
          )
        : [command];
    const movements = candidates.filter(
      ({ action }) => action.definition.id === "move-route",
    );
    if (movements.length !== 1) return [];
    const { route, subject, minSteps, maxSteps } = movements[0].action.props;
    if (
      subject !== "self" ||
      !grid.children.some(({ id, type }) => type === "route" && id === route) ||
      typeof minSteps !== "number" ||
      typeof maxSteps !== "number"
    )
      return [];

    const count = maxSteps - minSteps + 1;
    // Large custom ranges and multi-move commands still play through the ordinary controls.
    if (count < 1 || count > 12) return [];
    const cells = new Map<string, number[]>();
    for (let offset = 0; offset < count; offset++) {
      let rolls = 0;
      const trial = runAction(run, control, () => {
        rolls++;
        return (offset + 0.5) / count;
      });
      const arrivals = trial.events.filter(({ type }) => type === "arrived");
      const [arrival] = arrivals;
      if (
        trial === run ||
        arrivals.length !== 1 ||
        rolls !== (count > 1 ? 1 : 0) ||
        arrival.actorId !== control.nodeId ||
        arrival.data?.routeId !== route ||
        !arrival.targetId
      )
        return [];
      const steps = cells.get(arrival.targetId) ?? [];
      steps.push(minSteps + offset);
      cells.set(arrival.targetId, steps);
    }
    return [{ control, cells }];
  });
}
