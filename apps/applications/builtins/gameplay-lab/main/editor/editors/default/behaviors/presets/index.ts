import { createRule, type RulePart } from "../../../../core/scene/model";

const land: RulePart = { type: "arrived", props: { scope: "self" } };
const adjust = (amount: number): RulePart => ({
  type: "adjust-number",
  props: {
    subject: "actor",
    node: "",
    attribute: "",
    amount,
    feedback: "show",
  },
});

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
        {
          type: "number",
          props: {
            subject: "actor",
            node: "",
            attribute: "",
            operator: "lt",
            threshold: 50,
          },
        },
      ],
      action: adjust(20),
    },
    "low-value-recovery",
  ),
  buttonAdvance: createRule(
    {
      event: { type: "command", props: { label: "前进" } },
      conditions: [],
      action: {
        type: "move-route",
        props: {
          subject: "self",
          route: "",
          minSteps: 1,
          maxSteps: 1,
          boundary: "stop",
        },
      },
    },
    "button-advance",
  ),
};
