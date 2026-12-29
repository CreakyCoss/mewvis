import { useState } from "react";
import { FlaskConical } from "lucide-react";
import { ErrorBoundary } from "design-system/components/error-boundary";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "design-system/components/ui/select";
import { PageTitle, ResetExample, ViewPicker, CodeSample, type View } from "../Showcase";
import { Inspector } from "./Inspector";
import type { LabNavigation } from "../useLabNavigation";
import { Applications } from "./Applications";
import { Agents } from "./Agents";
import { Appearance, type AppearancePreview } from "./Appearance";
import { Models } from "./Models";
import { Management } from "./Management";
import { scenarios, type Pattern, type Scenario } from "./catalog";
import { Detail } from "./Detail";
import { Files } from "./Files";
import { Settings } from "./Settings";
import { SplitEditor } from "./SplitEditor";
import { recipes } from "./recipes";

export function Patterns({
  navigation,
  pattern,
  settings,
  systemMode,
}: AppearancePreview & { navigation: LabNavigation; pattern: Pattern }) {
  const { guard, requestChange } = navigation;
  const [scenario, setScenario] = useState<Scenario>("normal");
  const [view, setView] = useState<View>("preview");
  const [version, setVersion] = useState(0);
  const Example = {
    applications: Applications,
    agents: Agents,
    appearance: Appearance,
    models: Models,
    management: Management,
    split: SplitEditor,
    settings: Settings,
    detail: Detail,
    files: Files,
  }[pattern.id];
  const recipe = recipes[pattern.id];
  const props = { scenario, recover: () => setScenario("normal") };

  return (
    <div className="patterns">
      <PageTitle title={pattern.title}>
        <div className="pattern-tools">
          {view === "preview" && (
            <>
              <Select
                value={scenario}
                onValueChange={(next) => {
                  if (scenario === "empty" || next === "empty") setVersion((v) => v + 1);
                  setScenario(next as Scenario);
                }}
              >
                <SelectTrigger
                  aria-label={"模拟状态，" + scenarios[scenario]}
                  title={"模拟状态 · " + scenarios[scenario]}
                  size="sm"
                  data-simulated={scenario !== "normal" || undefined}
                  className="max-w-40 border-0 bg-transparent text-muted-foreground shadow-none data-simulated:bg-primary-subtle data-simulated:text-primary"
                >
                  <FlaskConical aria-hidden className="hidden size-icon @max-[24rem]/lab:block" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="end">
                  {pattern.scenarios.map((value) => (
                    <SelectItem key={value} value={value}>
                      {scenarios[value]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <ResetExample
                label="重置示例"
                onClick={() =>
                  requestChange(() => {
                    setVersion((v) => v + 1);
                    setScenario("normal");
                  })
                }
              />
            </>
          )}
          <ViewPicker view={view} onChange={setView} />
        </div>
      </PageTitle>
      <Inspector pattern={pattern} view={view} inspect={() => setView("inspect")}>
        <ErrorBoundary key={version} resetKey={pattern.id}>
          <Example {...props} guard={guard} settings={settings} systemMode={systemMode} />
        </ErrorBoundary>
      </Inspector>
      {view === "code" && (
        <CodeSample title={pattern.title} description="精简用法，省略模拟请求和异常状态" code={recipe} />
      )}
    </div>
  );
}
