import { useState } from "react";
import { Page } from "design-system/components/layout/page-layout";
import { Stack } from "design-system/components/layout/stack";
import { StatusBar } from "design-system/components/layout/status-bar";
import { Section } from "design-system/components/layout/section";
import { SplitView, Master, Detail } from "design-system/components/layout/split-view";
import { PageHeader } from "design-system/components/page-header";
import { Button } from "design-system/components/ui/button";
import { Switch } from "design-system/components/ui/switch";
import { examples } from "../patterns/libraries";

function PageDemo({ compact = false }) {
  const [aside, setAside] = useState(false);
  const [footer, setFooter] = useState(false);
  return (
    <Stack className="w-full">
      {!compact && (
        <Stack direction="row" gap="group" className="text-label">
          <label className="app-touch-target flex items-center gap-2">
            <Switch checked={aside} onCheckedChange={setAside} />
            显示辅助区
          </label>
          <label className="app-touch-target flex items-center gap-2">
            <Switch checked={footer} onCheckedChange={setFooter} />
            显示底栏
          </label>
        </Stack>
      )}
      <div className={(compact ? "h-36" : "h-96") + " w-full overflow-hidden rounded-control border bg-card"}>
        <Page
          header={<PageHeader variant="plain" title="知识库" />}
          aside={
            aside && (
              <Section variant="panel" title="属性">
                <p className="text-label">团队可见</p>
              </Section>
            )
          }
          footer={footer && <StatusBar>共 {examples.length} 项</StatusBar>}
        >
          <ul className="divide-y text-label">
            {examples.map((item) => (
              <li key={item.id} className="py-3">
                {item.name}
              </li>
            ))}
          </ul>
        </Page>
      </div>
    </Stack>
  );
}

function SplitDemo() {
  const [current, setCurrent] = useState(examples[0]!);
  const [pane, setPane] = useState<"master" | "detail">("master");
  return (
    <SplitView
      className="h-44 w-full overflow-hidden rounded-control border bg-card"
      activePane={pane}
      onBack={() => setPane("master")}
    >
      <Master>
        <div className="grid gap-1 p-2">
          {examples.slice(0, 3).map((item) => (
            <Button
              key={item.id}
              variant={item === current ? "secondary" : "ghost"}
              className="justify-start"
              onClick={() => {
                setCurrent(item);
                setPane("detail");
              }}
            >
              {item.name}
            </Button>
          ))}
        </div>
      </Master>
      <Detail className="p-inset">
        <Section title={current.name} description={current.description} />
      </Detail>
    </SplitView>
  );
}

export const collections = {
  "page-layout": <PageDemo />,
  "split-view": <SplitDemo />,
};

export const collectionThumbnails = {
  "page-layout": <PageDemo compact />,
};
