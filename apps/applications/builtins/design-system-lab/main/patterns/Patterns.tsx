import { useState } from "react";
import { FlaskConical, RotateCcw } from "lucide-react";
import { ErrorBoundary } from "design-system/components/error-boundary";
import { Button } from "design-system/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "design-system/components/ui/select";
import { CopyValue } from "../ui";
import type { LabNavigation } from "../useLabNavigation";
import { Applications } from "./Applications";
import { Agents } from "./Agents";
import { Appearance, type AppearancePreview } from "./Appearance";
import { Models } from "./Models";
import { Management } from "./Management";
import { scenarios, type Scenario } from "./catalog";
import { Detail } from "./Detail";
import { Files } from "./Files";
import { Settings } from "./Settings";
import { SplitEditor } from "./SplitEditor";
import { recipes } from "./recipes";

export function Patterns({ navigation, settings, systemMode }: AppearancePreview & { navigation: LabNavigation }) {
  const { pattern, guard, requestChange } = navigation;
  const [scenario, setScenario] = useState<Scenario>("normal");
  const [code, setCode] = useState(false);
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
      <div className="library-toolbar">
        <h1 className="text-label font-medium text-muted-foreground">{pattern.title}</h1>
        <div className="pattern-tools">
          {!code && (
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
              <Button
                size="icon-sm"
                variant="ghost"
                className="text-muted-foreground"
                aria-label="重置示例"
                title="重置示例"
                onClick={() =>
                  requestChange(() => {
                    setVersion((v) => v + 1);
                    setScenario("normal");
                  })
                }
              >
                <RotateCcw aria-hidden />
              </Button>
            </>
          )}
          <div className="library-tabs" role="group" aria-label="范例视图">
            <button type="button" className="app-control-focus" aria-pressed={!code} onClick={() => setCode(false)}>
              预览
            </button>
            <button type="button" className="app-control-focus" aria-pressed={code} onClick={() => setCode(true)}>
              代码
            </button>
          </div>
        </div>
      </div>
      <section key={version} hidden={code} className="pattern-frame" aria-label={pattern.title + "预览"}>
        <ErrorBoundary resetKey={pattern.id}>
          <Example {...props} guard={guard} settings={settings} systemMode={systemMode} />
        </ErrorBoundary>
      </section>
      {code && (
        <div className="library-source">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-caption text-muted-foreground">TSX · 精简用法，省略模拟请求和异常状态</span>
            <CopyValue
              value={recipe}
              label={"复制" + pattern.title + "代码"}
              className="app-touch-target px-1 text-primary"
            >
              复制
            </CopyValue>
          </div>
          <pre aria-label={pattern.title + "用法"} tabIndex={0} className="app-control-focus library-code">
            <code>{recipe}</code>
          </pre>
        </div>
      )}
    </div>
  );
}
