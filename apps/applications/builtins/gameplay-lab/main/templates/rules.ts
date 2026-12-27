import { part } from "../editor/core/behaviors/resolve";
import type { BehaviorRegistry } from "../editor/core/behaviors/registry";
import {
  createRule,
  type RulePart,
  type Values,
} from "../editor/core/scene/model";

type Subject = "self" | "actor" | { node: string };
type Comparison = "lt" | "lte" | "eq" | "gte" | "gt";

function target(subject: Subject): Values {
  return typeof subject === "string"
    ? { subject }
    : { subject: "node", node: subject.node };
}

export function templateRules({
  actions,
  conditions,
  events,
}: BehaviorRegistry) {
  return {
    rule(
      id: string,
      event: RulePart,
      action: RulePart,
      checks: RulePart[] = [],
    ) {
      return createRule({ event, conditions: checks, action }, id);
    },
    command: (label = "") => part("command", events, { label }),
    arrived: (scope: "self" | "grid" | "source" = "self") =>
      part("arrived", events, { scope }),
    signal: (name: string, scope: "all" | "source" = "all") =>
      part("signal", events, { name, scope }),
    emit: (name: string) => part("emit-signal", actions, { name }),
    compare: (
      attribute: string,
      operator: Comparison,
      threshold: number,
      subject: Subject = "self",
    ) =>
      part("number", conditions, {
        ...target(subject),
        attribute,
        operator,
        threshold,
      }),
    adjust: (
      attribute: string,
      amount: number,
      subject: Subject = "self",
      feedback: "show" | "silent" = "show",
    ) =>
      part("adjust-number", actions, {
        ...target(subject),
        attribute,
        amount,
        feedback,
      }),
    move: (
      route: string,
      minSteps = 1,
      maxSteps = minSteps,
      boundary = "stop",
    ) => part("move-route", actions, { route, minSteps, maxSteps, boundary }),
    describe: (message: string) => part("report-message", actions, { message }),
    finish: (outcome: "success" | "failure", message: string) =>
      part("finish-run", actions, { outcome, message }),
  };
}
