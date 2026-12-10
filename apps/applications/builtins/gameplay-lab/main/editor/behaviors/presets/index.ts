import { createRule } from "../../scene/model";
import { actions, conditions, events, part } from "..";

const land = part("arrived", events, { scope: "self" });
const adjust = (amount: number) =>
  part("adjust-number", actions, { subject: "actor", amount });

export const rulePresets = {
  landingFee: createRule(
    { event: land, conditions: [], action: adjust(-10) },
    "landing-fee",
  ),
  landingReward: createRule(
    { event: land, conditions: [], action: adjust(20) },
    "landing-reward",
  ),
  lowValueRecovery: createRule(
    {
      event: land,
      conditions: [
        part("number", conditions, {
          subject: "actor",
          operator: "lt",
          threshold: 50,
        }),
      ],
      action: adjust(20),
    },
    "low-value-recovery",
  ),
  buttonAdvance: createRule(
    {
      event: part("command", events, { label: "前进" }),
      conditions: [],
      action: part("move-route", actions, {
        subject: "self",
        minSteps: 1,
        maxSteps: 1,
        boundary: "stop",
      }),
    },
    "button-advance",
  ),
};
