import type { Project } from "../../projects/model";
import { cardScoringUi } from "./card-scoring-ui";
import type { NumericFrameworkUi } from "./numeric-ui-contracts";
export function numericFrameworkUi(
  project: Project,
): NumericFrameworkUi | null {
  return project.direction === "card-scoring" &&
    project.model.format === "gameplay-card-v1"
    ? cardScoringUi
    : null;
}
