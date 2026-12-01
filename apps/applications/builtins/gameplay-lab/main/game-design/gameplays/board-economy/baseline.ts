import { copy } from "../../shared/utils";
import {
  createStructureRegistry,
  type StructureDeclaration,
} from "../../structures";
import baseline from "./baseline.json";
import type { BoardModel } from "./model";
import { validateBoard } from "./validation";

// File shape lives here. Playability and draft rules remain in validateBoard.
const boardConfig: StructureDeclaration = {
  id: "board-economy",
  version: 1,
  dataSchema: {
    type: "object",
    required: ["format", "id", "name", "description", "rules", "tiles"],
    additionalProperties: false,
    properties: {
      format: { const: "gameplay-board-economy-v1" },
      id: { type: "string" },
      name: { type: "string" },
      description: { type: "string" },
      rules: {
        type: "object",
        required: ["players", "initialCash", "salary", "diceSides", "maxTurns"],
        additionalProperties: false,
        properties: {
          players: { type: "array", items: { type: "string" } },
          initialCash: { type: "integer" },
          salary: { type: "integer" },
          diceSides: { type: "integer" },
          maxTurns: { type: "integer" },
        },
      },
      tiles: {
        type: "array",
        items: {
          type: "object",
          required: ["id", "name", "type", "price", "rent"],
          additionalProperties: false,
          properties: {
            id: { type: "string" },
            name: { type: "string" },
            type: { enum: ["start", "property", "rest"] },
            price: { type: "integer" },
            rent: { type: "integer" },
          },
        },
      },
    },
  },
  defaults: baseline,
};

export function createBoardBaseline(): BoardModel {
  createStructureRegistry([boardConfig]);
  const issues = validateBoard(baseline);
  if (issues.length)
    throw new Error(issues.map((issue) => issue.message).join(" "));
  return copy(baseline) as BoardModel;
}
